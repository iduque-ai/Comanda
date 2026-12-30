-- Esquema PostgreSQL + PostGIS + pgvector para sincronizacion multi-dispositivo
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS places_cache (
  place_id TEXT PRIMARY KEY,
  location GEOGRAPHY(Point, 4326),
  primary_category TEXT,
  price_tier SMALLINT CHECK (price_tier BETWEEN 1 AND 4),
  cached_rating NUMERIC(2,1),
  cached_reviews_count INTEGER,
  cached_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_places_location ON places_cache USING GIST (location);

CREATE TABLE IF NOT EXISTS user_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_private BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS list_items (
  list_id UUID NOT NULL REFERENCES user_lists(id) ON DELETE CASCADE,
  place_id TEXT NOT NULL REFERENCES places_cache(place_id),
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (list_id, place_id)
);

CREATE TABLE IF NOT EXISTS user_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  place_id TEXT NOT NULL REFERENCES places_cache(place_id),
  user_score NUMERIC(3,1) NOT NULL CHECK (user_score BETWEEN 1.0 AND 10.0),
  private_comment TEXT,
  visited_at DATE NOT NULL DEFAULT CURRENT_DATE,
  comment_embedding VECTOR(1536),
  UNIQUE (user_id, place_id, visited_at)
);
