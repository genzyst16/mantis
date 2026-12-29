ALTER TABLE public.utility_outlets
  ADD COLUMN IF NOT EXISTS is_three_phase BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS multiplier NUMERIC(10, 4) NOT NULL DEFAULT 1
    CHECK (multiplier > 0);

ALTER TABLE public.utility_outlets
  DROP CONSTRAINT IF EXISTS utility_outlets_three_phase_electricity_only;

ALTER TABLE public.utility_outlets
  ADD CONSTRAINT utility_outlets_three_phase_electricity_only
    CHECK (utility_type = 'electricity' OR (is_three_phase = false AND multiplier = 1));

ALTER TABLE public.utility_readings
  ADD COLUMN IF NOT EXISTS multiplier NUMERIC(10, 4) NOT NULL DEFAULT 1
    CHECK (multiplier > 0),
  ADD COLUMN IF NOT EXISTS actual_consumption NUMERIC(14, 2)
    GENERATED ALWAYS AS (ROUND((current_reading - previous_reading) * multiplier, 2)) STORED,
  ADD COLUMN IF NOT EXISTS occupancy_rate NUMERIC(5, 2)
    CHECK (occupancy_rate IS NULL OR (occupancy_rate >= 0 AND occupancy_rate <= 100));
