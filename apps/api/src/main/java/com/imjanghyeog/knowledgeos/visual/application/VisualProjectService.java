package com.imjanghyeog.knowledgeos.visual.application;

import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.INVALID_STRUCTURE;
import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.PROJECT_NOT_FOUND;
import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.STALE_PROJECT_REVISION;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import com.imjanghyeog.knowledgeos.visual.application.VisualOutputService;
import com.imjanghyeog.knowledgeos.visual.domain.VisualPublicationFailure;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectEntity;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectJpaRepository;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectJsonCodec;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectRevisionEntity;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectRevisionJpaRepository;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectRevisionSummaryProjection;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectSummaryProjection;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationProject;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VisualProjectService {

    private static final int CHANGE_REASON_MAX_LENGTH = 500;
    private static final Sort PROJECT_ORDER =
            Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id"));
    private static final Sort REVISION_ORDER = Sort.by(Sort.Order.desc("revisionNumber"));

    private final VisualProjectJpaRepository projects;
    private final VisualProjectRevisionJpaRepository revisions;
    private final VisualProjectJsonCodec codec;
    private final VisualOutputService outputs;
    private final Clock clock;

    public VisualProjectService(
            VisualProjectJpaRepository projects,
            VisualProjectRevisionJpaRepository revisions,
            VisualProjectJsonCodec codec,
            VisualOutputService outputs) {
        this.projects = projects;
        this.revisions = revisions;
        this.codec = codec;
        this.outputs = outputs;
        this.clock = Clock.systemUTC();
    }

    @Transactional
    public VisualProjectView create(
            String actorId, CreateVisualProject command, String correlationId) {
        VisualExplanationProject project =
                new VisualExplanationProject(
                        command.schemaVersion(), UUID.randomUUID(), command.scenes());
        Instant now = clock.instant();
        JsonNode payload = codec.encode(project);
        VisualProjectEntity entity =
                projects.saveAndFlush(VisualProjectEntity.create(actorId, project, payload, now));
        revisions.save(
                VisualProjectRevisionEntity.create(
                        project,
                        payload,
                        1,
                        VisualProjectLifecycle.DRAFT,
                        VisualProjectVisibility.PRIVATE,
                        "Initial creation",
                        actorId,
                        now));
        saveOutput(project, 1);
        return VisualProjectView.from(entity, codec);
    }

    @Transactional(readOnly = true)
    public VisualProjectPage<VisualProjectSummary> list(String actorId, int page, int size) {
        Page<VisualProjectSummaryProjection> result =
                projects.findProjectedByOwnerProviderId(
                        actorId, PageRequest.of(page, size, PROJECT_ORDER));
        return new VisualProjectPage<>(
                result.map(VisualProjectSummary::from).getContent(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages());
    }

    @Transactional(readOnly = true)
    public VisualProjectView get(String actorId, UUID projectId) {
        return VisualProjectView.from(ownedEntity(actorId, projectId), codec);
    }

    @Transactional
    public VisualProjectView update(
            String actorId,
            UUID projectId,
            int expectedRevisionNumber,
            VisualExplanationProject project,
            String changeReason,
            String correlationId) {
        VisualProjectEntity current = ownedEntity(actorId, projectId);
        if (!projectId.equals(project.id())) {
            throw failure(INVALID_STRUCTURE, "Project id does not match the persisted project");
        }
        String reason = normalizeReason(changeReason);
        int nextRevisionNumber;
        try {
            nextRevisionNumber = Math.addExact(expectedRevisionNumber, 1);
        } catch (ArithmeticException exception) {
            throw failure(INVALID_STRUCTURE, "Expected revision number is invalid");
        }
        if (expectedRevisionNumber < 1) {
            throw failure(INVALID_STRUCTURE, "Expected revision number must be positive");
        }

        Instant now = clock.instant();
        JsonNode payload = codec.encode(project);
        int updated =
                projects.updateIfCurrentRevisionMatches(
                        projectId,
                        actorId,
                        expectedRevisionNumber,
                        nextRevisionNumber,
                        project.schemaVersion(),
                        payload,
                        now);
        if (updated == 0) {
            throw failure(
                    STALE_PROJECT_REVISION,
                    "The visual project changed after the requested revision was loaded");
        }

        revisions.save(
                VisualProjectRevisionEntity.create(
                        project,
                        payload,
                        nextRevisionNumber,
                        current.getLifecycle(),
                        current.getVisibility(),
                        reason,
                        actorId,
                        now));
        saveOutput(project, nextRevisionNumber);
        return get(actorId, projectId);
    }

    @Transactional(readOnly = true)
    public VisualProjectPage<VisualProjectRevisionSummary> listRevisions(
            String actorId, UUID projectId, int page, int size) {
        ownedEntity(actorId, projectId);
        Page<VisualProjectRevisionSummaryProjection> result =
                revisions.findProjectedByProjectId(
                        projectId, PageRequest.of(page, size, REVISION_ORDER));
        return new VisualProjectPage<>(
                result.map(VisualProjectRevisionSummary::from).getContent(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages());
    }

    @Transactional(readOnly = true)
    public VisualProjectRevisionView getRevision(
            String actorId, UUID projectId, int revisionNumber) {
        ownedEntity(actorId, projectId);
        return revisions
                .findByProjectIdAndRevisionNumber(projectId, revisionNumber)
                .map(revision -> VisualProjectRevisionView.from(revision, codec))
                .orElseThrow(
                        () -> failure(PROJECT_NOT_FOUND, "Visual project revision was not found"));
    }

    private VisualProjectEntity ownedEntity(String actorId, UUID projectId) {
        return projects.findByIdAndOwnerProviderId(projectId, actorId)
                .orElseThrow(() -> failure(PROJECT_NOT_FOUND, "Visual project was not found"));
    }

    private static String normalizeReason(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String reason = value.trim();
        if (reason.length() > CHANGE_REASON_MAX_LENGTH) {
            throw failure(INVALID_STRUCTURE, "Change reason exceeds its size limit");
        }
        return reason;
    }

    private void saveOutput(VisualExplanationProject project, int revisionNumber) {
        try {
            outputs.saveOutput(project, revisionNumber);
        } catch (VisualPublicationFailure failure) {
            throw failure(INVALID_STRUCTURE, "The rendered visual exceeds its size limit");
        }
    }

    private static VisualExplanationException failure(
            com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode code,
            String message) {
        return new VisualExplanationException(code, message);
    }

    public record CreateVisualProject(int schemaVersion, List<VisualScene> scenes) {}
}
