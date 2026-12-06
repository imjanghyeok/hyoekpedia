-- Introduction data follows the existing explicit project publication boundary.
ALTER TABLE projects ADD COLUMN showcase_json jsonb;
ALTER TABLE published_projects ADD COLUMN showcase_json jsonb;
ALTER TABLE projects ADD CONSTRAINT project_showcase_object CHECK (showcase_json IS NULL OR jsonb_typeof(showcase_json) = 'object');
ALTER TABLE published_projects ADD CONSTRAINT published_project_showcase_object CHECK (showcase_json IS NULL OR jsonb_typeof(showcase_json) = 'object');
