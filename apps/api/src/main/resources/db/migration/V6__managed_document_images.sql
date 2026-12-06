CREATE TABLE document_assets (
    id UUID PRIMARY KEY,
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    content_type VARCHAR(20) NOT NULL CHECK (content_type IN ('image/png','image/jpeg')),
    image_bytes BYTEA NOT NULL CHECK (octet_length(image_bytes) BETWEEN 1 AND 8388608),
    width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 4096),
    height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 4096),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (document_id, id),
    CHECK (width::bigint * height <= 12000000)
);
CREATE TABLE working_document_assets (
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    asset_id UUID NOT NULL,
    PRIMARY KEY (document_id, asset_id),
    FOREIGN KEY (document_id, asset_id) REFERENCES document_assets(document_id,id)
);
CREATE TABLE published_document_assets (
    document_id UUID NOT NULL REFERENCES published_document_snapshots(document_id) ON DELETE CASCADE,
    asset_id UUID NOT NULL,
    PRIMARY KEY (document_id, asset_id),
    FOREIGN KEY (document_id, asset_id) REFERENCES document_assets(document_id,id)
);
-- Reverse working lookup supports deletion checks and FK enforcement.
CREATE INDEX idx_working_asset_lookup ON working_document_assets(asset_id);
-- Public asset lookup uses asset_id before checking its source's live publication eligibility.
CREATE INDEX idx_published_asset_lookup ON published_document_assets(asset_id);
