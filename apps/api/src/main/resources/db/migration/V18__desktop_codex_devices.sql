-- Device credentials have AI transport scope only. No owner session or publication grant.
CREATE TABLE codex_desktop_devices (
 id uuid PRIMARY KEY, owner_id varchar(200) NOT NULL, label varchar(80) NOT NULL,
 state varchar(16) NOT NULL CHECK(state IN ('PAIRING','ACTIVE','REVOKED')),
 pairing_hash char(64), pairing_expires_at timestamptz, token_hash char(64) UNIQUE,
 model varchar(120), cli_version varchar(120), ready boolean NOT NULL DEFAULT false,
 last_seen_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz
);
CREATE UNIQUE INDEX codex_one_active_device ON codex_desktop_devices(owner_id) WHERE state='ACTIVE';
CREATE INDEX codex_owner_devices ON codex_desktop_devices(owner_id,created_at DESC);
ALTER TABLE blog_ai_jobs ADD COLUMN desktop_device_id uuid REFERENCES codex_desktop_devices(id);
ALTER TABLE blog_ai_jobs ADD COLUMN desktop_claim_hash char(64);
