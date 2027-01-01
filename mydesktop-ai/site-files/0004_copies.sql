CREATE TABLE ath_private_copies(
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 name TEXT NOT NULL,
 files TEXT NOT NULL,
 created INTEGER NOT NULL
);
