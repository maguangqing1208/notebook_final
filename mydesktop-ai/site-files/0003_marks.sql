CREATE TABLE ath_project_marks(
 project_id TEXT NOT NULL REFERENCES ath_shared_projects(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK (kind IN ('star','bookmark')),
 PRIMARY KEY(project_id,kind,user_id)
);
