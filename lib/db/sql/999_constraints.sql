-- Runs AFTER the generated table DDL. drizzle-kit will not generate any of this.
--
-- ═══════════════════════════════════════════════════════════════════════════
-- The constraint that makes this app correct.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- An application-level "is this slot free?" check is a race condition with extra
-- steps: two requests can both read *free* before either writes. This constraint
-- is the only thing that actually prevents double-booking. The app-level check
-- stays, but only so the error message is nice — the database is the authority.
--
-- The partial WHERE is what lets a cancelled appointment free its slot for
-- someone else, and it is also why a walk-in (which is just an appointment with
-- kind='walkin') can never be double-booked over by an online booking.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'appointments_no_overlap'
  ) THEN
    ALTER TABLE appointments
      ADD CONSTRAINT appointments_no_overlap
      EXCLUDE USING gist (
        staff_id WITH =,
        tstzrange(starts_at, ends_at) WITH &&
      ) WHERE (status IN ('pending', 'confirmed', 'in_progress'));
  END IF;
END $$;

-- ═══════════════════════════════════════════════════════════════════════════
-- Geo index for the nearby search.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- The PostGIS original was:
--   CREATE INDEX salons_location_geog_gix ON salons USING gist ((location::geography));
-- The earthdistance equivalent indexes the same projection this codebase queries
-- through, so `earth_box(...) @> ll_to_earth(lat, lng)` is an index scan.
--
-- ⚠ ll_to_earth(LATITUDE, LONGITUDE) — latitude first.
CREATE INDEX IF NOT EXISTS salons_earth_gix
  ON salons USING gist (ll_to_earth(lat, lng))
  WHERE lat IS NOT NULL AND lng IS NOT NULL;

-- Only active salons are ever searched, so keep that slice cheap.
CREATE INDEX IF NOT EXISTS salons_active_idx
  ON salons (status)
  WHERE status = 'active';

-- The live board reads exactly this slice, once per salon per poll.
CREATE INDEX IF NOT EXISTS appointments_live_idx
  ON appointments (salon_id, local_date, status)
  WHERE status IN ('pending', 'confirmed', 'in_progress');

-- A rating average per salon is read on every wait-board row.
CREATE INDEX IF NOT EXISTS reviews_salon_rating_idx ON reviews (salon_id, rating);

-- Ratings and prices are 1..5 and non-negative. Cheap, and it catches a bad
-- seed or a bad migration before the UI has to render nonsense.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_rating_range') THEN
    ALTER TABLE reviews ADD CONSTRAINT reviews_rating_range CHECK (rating BETWEEN 1 AND 5);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'services_price_non_negative') THEN
    ALTER TABLE services ADD CONSTRAINT services_price_non_negative CHECK (price_minor >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'services_duration_positive') THEN
    ALTER TABLE services ADD CONSTRAINT services_duration_positive CHECK (duration_min > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_ends_after_starts') THEN
    ALTER TABLE appointments ADD CONSTRAINT appointments_ends_after_starts CHECK (ends_at > starts_at);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'salon_hours_weekday_range') THEN
    ALTER TABLE salon_hours ADD CONSTRAINT salon_hours_weekday_range CHECK (weekday BETWEEN 0 AND 6);
  END IF;
END $$;
