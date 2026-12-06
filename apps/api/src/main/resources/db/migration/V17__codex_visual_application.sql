-- Application reference is private; no public visual or document pin is created by AI generation.
ALTER TABLE blog_ai_jobs ADD COLUMN applied_visual_project_id uuid REFERENCES visual_explanation_projects(id);
CREATE INDEX blog_ai_visual_history ON blog_ai_jobs(owner_id, applied_visual_project_id, created_at DESC) WHERE applied_visual_project_id IS NOT NULL;
