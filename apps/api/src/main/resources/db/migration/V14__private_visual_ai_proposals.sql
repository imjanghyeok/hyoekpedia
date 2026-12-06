CREATE TABLE ai_prompt_templates (
    prompt_key varchar(60) NOT NULL,
    prompt_version integer NOT NULL CHECK (prompt_version > 0),
    instructions text NOT NULL CHECK (octet_length(instructions) <= 8192),
    output_schema jsonb NOT NULL,
    PRIMARY KEY (prompt_key, prompt_version)
);
CREATE FUNCTION prevent_ai_prompt_template_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Used prompt templates are immutable';
END;
$$;
CREATE TRIGGER immutable_ai_prompt_templates BEFORE UPDATE OR DELETE ON ai_prompt_templates
FOR EACH ROW EXECUTE FUNCTION prevent_ai_prompt_template_change();

CREATE TABLE visual_ai_sessions (
    id uuid PRIMARY KEY,
    owner_id varchar(255) NOT NULL,
    project_id uuid NOT NULL REFERENCES visual_explanation_projects(id),
    target_revision integer NOT NULL CHECK (target_revision > 0),
    scene_index integer NOT NULL CHECK (scene_index >= -1),
    excerpt text NOT NULL CHECK (length(excerpt) BETWEEN 1 AND 6000 AND octet_length(excerpt) <= 16384),
    excerpt_sha256 char(64) NOT NULL,
    next_stage integer NOT NULL DEFAULT 0 CHECK (next_stage BETWEEN 0 AND 4),
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    accepted jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(accepted) = 'array'),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
);
-- Owner history queries and the single active call gate justify these indexes.
CREATE INDEX visual_ai_sessions_owner_history ON visual_ai_sessions(owner_id, project_id, created_at DESC);
CREATE TABLE visual_ai_jobs (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES visual_ai_sessions(id),
    owner_id varchar(255) NOT NULL,
    session_version integer NOT NULL CHECK (session_version > 0),
    stage integer NOT NULL CHECK (stage BETWEEN 0 AND 3),
    prompt_key varchar(60) NOT NULL,
    prompt_version integer NOT NULL,
    provider varchar(60) NOT NULL,
    model varchar(120) NOT NULL,
    fixture boolean NOT NULL,
    parameters jsonb NOT NULL,
    input_context jsonb NOT NULL CHECK (octet_length(input_context::text) <= 32768),
    input_sha256 char(64) NOT NULL,
    status varchar(20) NOT NULL CHECK (status IN ('RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED')),
    error_code varchar(60),
    raw_output text CHECK (octet_length(raw_output) <= 16384),
    proposed_output jsonb,
    input_tokens integer CHECK (input_tokens >= 0),
    output_tokens integer CHECK (output_tokens >= 0),
    started_at timestamptz NOT NULL,
    completed_at timestamptz,
    deadline_at timestamptz NOT NULL,
    review_state varchar(30) NOT NULL DEFAULT 'PENDING' CHECK (review_state IN ('PENDING', 'ACCEPTED', 'EDITED_ACCEPTED', 'REJECTED', 'DEFERRED')),
    FOREIGN KEY (prompt_key, prompt_version) REFERENCES ai_prompt_templates(prompt_key, prompt_version)
);
CREATE UNIQUE INDEX visual_ai_one_running_per_owner ON visual_ai_jobs(owner_id) WHERE status = 'RUNNING';
CREATE INDEX visual_ai_jobs_owner_day ON visual_ai_jobs(owner_id, started_at DESC);
CREATE INDEX visual_ai_jobs_session_history ON visual_ai_jobs(session_id, started_at DESC);
CREATE TABLE visual_ai_reviews (
    id uuid PRIMARY KEY,
    job_id uuid NOT NULL REFERENCES visual_ai_jobs(id),
    actor_id varchar(255) NOT NULL,
    action varchar(30) NOT NULL CHECK (action IN ('ACCEPT', 'EDIT_ACCEPT', 'REJECT', 'DEFER')),
    reason varchar(500),
    applied_output jsonb,
    applied_revision integer,
    reviewed_at timestamptz NOT NULL
);
CREATE INDEX visual_ai_reviews_job_history ON visual_ai_reviews(job_id, reviewed_at);
