-- AI jobs are private proposals; they never create or publish articles.
CREATE TABLE blog_ai_jobs (
 id uuid PRIMARY KEY,
 owner_id varchar(255) NOT NULL,
 editor_session_id uuid NOT NULL,
 input jsonb NOT NULL CHECK (octet_length(input::text) <= 70000),
 input_hash char(64) NOT NULL,
 status varchar(24) NOT NULL CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED','CANCELLED','UNKNOWN')),
 error_code varchar(60),
 provider varchar(60) NOT NULL,
 model varchar(120) NOT NULL,
 cli_version varchar(120) NOT NULL,
 fixture boolean NOT NULL,
 prompt_version varchar(60) NOT NULL,
 raw_output text CHECK (octet_length(raw_output) <= 65536),
 proposed_output jsonb,
 applied_output jsonb,
 review_state varchar(24) NOT NULL DEFAULT 'PENDING' CHECK (review_state IN ('PENDING','ACCEPTED','EDITED_ACCEPTED','REJECTED')),
 input_tokens integer CHECK (input_tokens >= 0),
 output_tokens integer CHECK (output_tokens >= 0),
 saved_document_id uuid REFERENCES documents(id),
 created_at timestamptz NOT NULL,
 deadline_at timestamptz,
 reviewed_at timestamptz
);
-- Active concurrency constraint and bounded owner history/day lookups.
CREATE UNIQUE INDEX blog_ai_one_active_owner ON blog_ai_jobs(owner_id) WHERE status IN ('QUEUED','RUNNING');
CREATE INDEX blog_ai_owner_history ON blog_ai_jobs(owner_id, editor_session_id, created_at DESC);
CREATE INDEX blog_ai_owner_day ON blog_ai_jobs(owner_id, created_at DESC);
