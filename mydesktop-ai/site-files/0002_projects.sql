CREATE TABLE ath_shared_projects(
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 folder TEXT NOT NULL,
 name TEXT NOT NULL,
 files TEXT NOT NULL,
 updated INTEGER NOT NULL,
 UNIQUE(owner_id,folder)
);
