CREATE TABLE ath_creator_profiles(
 owner_id TEXT PRIMARY KEY,
 public_id TEXT NOT NULL UNIQUE,
 display_name TEXT NOT NULL
);
