-- Keep the positive public eligibility rule available to every read projection.
CREATE VIEW public_articles AS
SELECT s.*
FROM published_document_snapshots s
JOIN documents d ON d.id = s.document_id
WHERE d.document_type = 'KNOWLEDGE'
  AND d.lifecycle_status = 'PUBLISHED'
  AND d.visibility = 'PUBLIC'
  AND s.visibility = 'PUBLIC';
