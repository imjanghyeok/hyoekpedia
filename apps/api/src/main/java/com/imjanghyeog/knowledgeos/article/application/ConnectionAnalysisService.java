package com.imjanghyeog.knowledgeos.article.application;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ConnectionAnalysisPort;
import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import io.swagger.v3.oas.annotations.media.Schema;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ConnectionAnalysisService implements ConnectionAnalysisPort {
    private final JdbcClient jdbc;
    private final InternalArticleLinks links;

    public ConnectionAnalysisService(
            JdbcClient jdbc,
            @Value("${knowledge-os.identity.application-base-url:http://localhost:3000}")
                    String origin) {
        this.jdbc = jdbc;
        links = new InternalArticleLinks(origin);
    }

    @Override
    public void lock(String ownerId) {
        jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(:owner,370))")
                .param("owner", ownerId)
                .query(Object.class)
                .single();
    }

    @Override
    public void schedule(String ownerId) {
        // A target's tags/slug/visibility affect other sources too. Coalesce rather than store
        // bodies.
        jdbc.sql(
                        """
            INSERT INTO document_connection_jobs(document_id,scope,owner_provider_id,input_revision,status)
            SELECT d.id,'WORKING',d.owner_provider_id,d.current_revision_number,'QUEUED'
            FROM documents d WHERE d.owner_provider_id=:owner AND d.document_type='KNOWLEDGE'
              AND d.lifecycle_status<>'ARCHIVED'
            UNION ALL
            SELECT p.document_id,'PUBLISHED',d.owner_provider_id,p.published_revision_number,'QUEUED'
            FROM public_articles p JOIN documents d ON d.id=p.document_id
            WHERE d.owner_provider_id=:owner AND d.document_type='KNOWLEDGE'
              AND d.lifecycle_status='PUBLISHED' AND d.visibility=p.visibility AND p.visibility='PUBLIC'
            ON CONFLICT(document_id,scope) DO UPDATE SET
                input_revision=excluded.input_revision,analyzer_version=1,
                generation=document_connection_jobs.generation+1,status='QUEUED',attempts=0,
                claim_token=NULL,lease_until=NULL,available_at=now(),error_code=NULL,updated_at=now()
            """)
                .param("owner", ownerId)
                .update();
    }

    @Transactional
    public Claim claim() {
        jdbc.sql(
                        "UPDATE document_connection_jobs SET status='FAILED',claim_token=NULL,lease_until=NULL,error_code='CONNECTION_LEASE_EXPIRED',updated_at=now() WHERE status='RUNNING' AND attempts=3 AND lease_until<now()")
                .update();
        List<Claim> claimed =
                jdbc.sql(
                                """
            WITH candidate AS (
              SELECT document_id,scope FROM document_connection_jobs
              WHERE attempts<3 AND available_at<=now()
                AND (status IN ('QUEUED','FAILED') OR (status='RUNNING' AND lease_until<now()))
              ORDER BY updated_at,document_id,scope FOR UPDATE SKIP LOCKED LIMIT 1
            ) UPDATE document_connection_jobs j SET status='RUNNING',attempts=j.attempts+1,
                claim_token=:token,lease_until=now()+interval '30 seconds',updated_at=now()
              FROM candidate c WHERE j.document_id=c.document_id AND j.scope=c.scope
              RETURNING j.document_id,j.scope,j.owner_provider_id,j.input_revision,j.generation,j.claim_token
            """)
                        .param("token", UUID.randomUUID())
                        .query(Claim.class)
                        .list();
        return claimed.isEmpty() ? null : claimed.getFirst();
    }

    @Transactional(timeout = 30)
    public void process(Claim claim) {
        lock(claim.ownerProviderId());
        jdbc.sql("SELECT id FROM documents WHERE id=:id FOR UPDATE")
                .param("id", claim.documentId())
                .query(UUID.class)
                .optional();
        boolean active =
                jdbc.sql(
                                "SELECT document_id FROM document_connection_jobs WHERE document_id=:id AND scope=:scope AND generation=:generation AND claim_token=:token AND status='RUNNING' AND lease_until>now() FOR UPDATE")
                        .param("id", claim.documentId())
                        .param("scope", claim.scope())
                        .param("generation", claim.generation())
                        .param("token", claim.claimToken())
                        .query(UUID.class)
                        .optional()
                        .isPresent();
        if (!active) return;
        boolean published = claim.scope().equals("PUBLISHED");
        String source = published ? "public_articles" : "documents";
        String sourceId = published ? "document_id" : "id";
        String revision = published ? "published_revision_number" : "current_revision_number";
        List<String> bodies =
                jdbc.sql(
                                "SELECT s.content_markdown FROM "
                                        + source
                                        + " s JOIN documents d ON d.id=s."
                                        + sourceId
                                        + " WHERE d.id=:id AND d.owner_provider_id=:owner AND s."
                                        + revision
                                        + "=:revision AND d.document_type='KNOWLEDGE' AND "
                                        + (published
                                                ? "d.lifecycle_status='PUBLISHED' AND d.visibility=s.visibility AND s.visibility='PUBLIC'"
                                                : "d.lifecycle_status<>'ARCHIVED'"))
                        .param("id", claim.documentId())
                        .param("owner", claim.ownerProviderId())
                        .param("revision", claim.inputRevision())
                        .query(String.class)
                        .list();
        if (bodies.isEmpty()) {
            // Other metadata commands also advance working revisions. Never lose a saved body
            // merely because one of those commands raced the reserved analysis.
            if (!published
                    && jdbc.sql(
                                            """
                UPDATE document_connection_jobs j SET input_revision=d.current_revision_number,
                  generation=j.generation+1,status='QUEUED',attempts=0,claim_token=NULL,lease_until=NULL,
                  available_at=now(),error_code=NULL,updated_at=now()
                FROM documents d WHERE j.document_id=d.id AND j.document_id=:id AND j.scope='WORKING'
                  AND d.owner_provider_id=:owner AND d.document_type='KNOWLEDGE'
                  AND d.lifecycle_status<>'ARCHIVED' AND d.current_revision_number>:revision
                """)
                                    .param("id", claim.documentId())
                                    .param("owner", claim.ownerProviderId())
                                    .param("revision", claim.inputRevision())
                                    .update()
                            == 1) return;
            finish(claim, "SUPERSEDED");
            return;
        }
        String target = published ? "public_articles" : "documents";
        String tid = published ? "document_id" : "id";
        String eligible =
                published
                        ? "d.lifecycle_status='PUBLISHED' AND d.visibility=t.visibility AND t.visibility='PUBLIC'"
                        : "d.lifecycle_status<>'ARCHIVED'";
        String candidates =
                " FROM "
                        + target
                        + " t JOIN documents d ON d.id=t."
                        + tid
                        + " WHERE d.owner_provider_id=:owner AND d.id<>:id AND d.document_type='KNOWLEDGE' AND t.slug IS NOT NULL AND "
                        + eligible;
        LinkedHashMap<UUID, Candidate> result = new LinkedHashMap<>();
        var slugs = links.slugs(bodies.getFirst());
        if (!slugs.isEmpty()) {
            jdbc.sql(
                            "SELECT d.id AS target_document_id,'LINK' AS reason,1 AS weight"
                                    + candidates
                                    + " AND t.slug IN (:slugs) ORDER BY t.slug,d.id LIMIT 32")
                    .param("owner", claim.ownerProviderId())
                    .param("id", claim.documentId())
                    .param("slugs", slugs)
                    .query(Candidate.class)
                    .list()
                    .forEach(c -> result.put(c.targetDocumentId(), c));
        }
        jdbc.sql(
                        "SELECT d.id AS target_document_id,'TAG' AS reason,(SELECT count(*)::int FROM document_tags a JOIN document_tags b ON a.normalized_name=b.normalized_name WHERE a.document_id=:id AND b.document_id=d.id) AS weight"
                                + candidates
                                + " AND EXISTS(SELECT 1 FROM document_tags a JOIN document_tags b ON a.normalized_name=b.normalized_name WHERE a.document_id=:id AND b.document_id=d.id) ORDER BY weight DESC,t.slug,d.id LIMIT 32")
                .param("owner", claim.ownerProviderId())
                .param("id", claim.documentId())
                .query(Candidate.class)
                .list()
                .forEach(c -> result.putIfAbsent(c.targetDocumentId(), c));
        if (!jdbc.sql(
                        "SELECT lease_until>clock_timestamp() FROM document_connection_jobs WHERE document_id=:id AND scope=:scope")
                .param("id", claim.documentId())
                .param("scope", claim.scope())
                .query(Boolean.class)
                .single()) {
            throw new IllegalStateException("Connection analysis deadline expired");
        }
        jdbc.sql(
                        "DELETE FROM automatic_document_connections WHERE source_document_id=:id AND scope=:scope")
                .param("id", claim.documentId())
                .param("scope", claim.scope())
                .update();
        for (Candidate c : result.values()) {
            jdbc.sql(
                            "INSERT INTO automatic_document_connections(source_document_id,scope,target_document_id,reason,weight,input_revision) VALUES(:id,:scope,:target,:reason,:weight,:revision)")
                    .param("id", claim.documentId())
                    .param("scope", claim.scope())
                    .param("target", c.targetDocumentId())
                    .param("reason", c.reason())
                    .param("weight", c.weight())
                    .param("revision", claim.inputRevision())
                    .update();
        }
        finish(claim, "SUCCEEDED");
    }

    private void finish(Claim c, String status) {
        jdbc.sql(
                        "UPDATE document_connection_jobs SET status=:status,claim_token=NULL,lease_until=NULL,error_code=NULL,updated_at=now() WHERE document_id=:id AND scope=:scope AND generation=:generation AND claim_token=:token")
                .param("status", status)
                .param("id", c.documentId())
                .param("scope", c.scope())
                .param("generation", c.generation())
                .param("token", c.claimToken())
                .update();
    }

    @Transactional
    public void failed(Claim c) {
        jdbc.sql(
                        "UPDATE document_connection_jobs SET status='FAILED',claim_token=NULL,lease_until=NULL,error_code='CONNECTION_ANALYSIS_FAILED',available_at=now()+interval '5 seconds',updated_at=now() WHERE document_id=:id AND scope=:scope AND generation=:generation AND claim_token=:token")
                .param("id", c.documentId())
                .param("scope", c.scope())
                .param("generation", c.generation())
                .param("token", c.claimToken())
                .update();
    }

    @Transactional(readOnly = true)
    public Analysis status(String owner, UUID id) {
        requireOwned(owner, id);
        List<Job> jobs =
                jdbc.sql(
                                "SELECT scope,status,input_revision,attempts,error_code,updated_at FROM document_connection_jobs WHERE document_id=:id ORDER BY scope")
                        .param("id", id)
                        .query(Job.class)
                        .list();
        List<Evidence> evidence =
                jdbc.sql(
                                """
            WITH manual AS (
                SELECT source_document_id,target_document_id,'WORKING'::varchar AS scope FROM document_relations
                UNION ALL
                SELECT r.source_document_id,r.target_document_id,'PUBLISHED'::varchar
                FROM document_relations r JOIN public_articles p ON p.document_id=r.source_document_id
            ), evidence AS (
                SELECT a.scope,a.target_document_id,a.reason,a.input_revision,false AS suppressed
                FROM automatic_document_connections a
                WHERE a.source_document_id=:id AND NOT EXISTS(SELECT 1 FROM manual m WHERE m.source_document_id=:id AND m.scope=a.scope AND m.target_document_id=a.target_document_id)
                  AND NOT EXISTS(SELECT 1 FROM document_connection_suppressions s WHERE s.source_document_id=:id AND s.scope='WORKING' AND s.target_document_id=a.target_document_id)
                UNION ALL
                SELECT m.scope,m.target_document_id,'MANUAL',0,false FROM manual m WHERE m.source_document_id=:id
                UNION ALL
                SELECT s.scope,s.target_document_id,'REMOVED',0,true FROM document_connection_suppressions s
                WHERE s.source_document_id=:id AND s.scope='WORKING'
                UNION ALL
                SELECT 'PUBLISHED',s.target_document_id,'REMOVED',0,true FROM document_connection_suppressions s
                JOIN public_articles p ON p.document_id=s.source_document_id
                WHERE s.source_document_id=:id AND s.scope='WORKING'
            ) SELECT e.scope,e.target_document_id,d.title,e.reason,e.input_revision,e.suppressed
            FROM evidence e JOIN documents d ON d.id=e.target_document_id AND d.owner_provider_id=:owner
            ORDER BY e.scope,e.reason,d.title,e.target_document_id
            """)
                        .param("id", id)
                        .param("owner", owner)
                        .query(Evidence.class)
                        .list();
        return new Analysis(jobs, evidence);
    }

    @Transactional
    public Analysis retry(String owner, UUID id) {
        lock(owner);
        requireOwned(owner, id);
        schedule(owner);
        return status(owner, id);
    }

    @Transactional
    public void backfill(String owner) {
        lock(owner);
        schedule(owner);
    }

    private void requireOwned(String owner, UUID id) {
        if (!jdbc.sql(
                        "SELECT EXISTS(SELECT 1 FROM documents WHERE id=:id AND owner_provider_id=:owner)")
                .param("id", id)
                .param("owner", owner)
                .query(Boolean.class)
                .single())
            throw new ContentException(
                    ContentErrorCode.DOCUMENT_NOT_FOUND, "Document was not found");
    }

    public record Claim(
            UUID documentId,
            String scope,
            String ownerProviderId,
            int inputRevision,
            long generation,
            UUID claimToken) {}

    private record Candidate(UUID targetDocumentId, String reason, int weight) {}

    @Schema(name = "ConnectionAnalysisJob")
    public record Job(
            String scope,
            String status,
            int inputRevision,
            int attempts,
            String errorCode,
            Instant updatedAt) {}

    @Schema(name = "ConnectionAnalysisEvidence")
    public record Evidence(
            String scope,
            UUID targetDocumentId,
            String title,
            String reason,
            int inputRevision,
            boolean suppressed) {}

    @Schema(name = "ConnectionAnalysisStatus")
    public record Analysis(List<Job> jobs, List<Evidence> evidence) {}
}
