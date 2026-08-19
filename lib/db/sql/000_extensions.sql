-- Runs BEFORE the generated table DDL.
--
-- btree_gist is what lets an EXCLUDE constraint mix `=` on a scalar with `&&`
-- on a range. Without it the appointments constraint cannot be created at all.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- cube + earthdistance stand in for PostGIS. `ll_to_earth(lat, lng)` projects a
-- lat/lng onto a 3-D point on the earth's surface and `earth_distance` returns
-- the great-circle distance in metres between two of them.
--
-- ⚠ ll_to_earth takes LATITUDE FIRST — the opposite order to PostGIS's
--   ST_MakePoint(lng, lat). Half the bugs in any geo feature are this line.
CREATE EXTENSION IF NOT EXISTS cube;
CREATE EXTENSION IF NOT EXISTS earthdistance;
