-- Credentials only; activity bodies are never persisted.
CREATE TABLE IF NOT EXISTS strava_credentials (
 athlete TEXT PRIMARY KEY, encrypted TEXT NOT NULL, scopes TEXT NOT NULL,
 expires INTEGER NOT NULL, refresh_lock TEXT, lock_until INTEGER NOT NULL DEFAULT 0,
 blocked_until INTEGER NOT NULL DEFAULT 0, refresh_started INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS strava_sessions (
 token_hash TEXT PRIMARY KEY, athlete TEXT NOT NULL, csrf TEXT NOT NULL, expires INTEGER NOT NULL,
 FOREIGN KEY (athlete) REFERENCES strava_credentials(athlete) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS strava_session_athlete ON strava_sessions(athlete);
CREATE TABLE IF NOT EXISTS strava_oauth (
 state_hash TEXT PRIMARY KEY, binding_hash TEXT NOT NULL, athlete TEXT, scopes TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS strava_publications (
 athlete TEXT NOT NULL, session_hash TEXT NOT NULL, marker TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','done')), activity_id TEXT,
 PRIMARY KEY(athlete, session_hash)
);
