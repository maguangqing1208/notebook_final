CREATE TABLE ath_file_delivery (
 owner_id TEXT NOT NULL,
 id TEXT NOT NULL,
 path TEXT NOT NULL,
 body TEXT,
 created_ms INTEGER NOT NULL,
 delivered_ms INTEGER,
 PRIMARY KEY(owner_id,id)
);
