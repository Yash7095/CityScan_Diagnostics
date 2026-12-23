DROP TABLE IF EXISTS visit_services CASCADE;
DROP TABLE IF EXISTS visits CASCADE;
DROP TABLE IF EXISTS appointments CASCADE;
DROP TABLE IF EXISTS resources CASCADE;
DROP TABLE IF EXISTS services CASCADE;
DROP TABLE IF EXISTS patients CASCADE;
DROP TABLE IF EXISTS activity_log CASCADE;

CREATE TABLE patients (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  gender TEXT,
  date_of_birth DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE services (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  duration_min INTEGER NOT NULL,
  resource_kind TEXT NOT NULL CHECK (resource_kind IN ('DOCTOR', 'STATION'))
);

CREATE TABLE resources (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('DOCTOR', 'STATION')),
  service_ids INTEGER[] NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('AVAILABLE', 'BUSY', 'UNAVAILABLE')),
  current_visit_service_id INTEGER
);

CREATE TABLE appointments (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('SCHEDULED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE visits (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  appointment_id INTEGER REFERENCES appointments(id),
  token TEXT NOT NULL UNIQUE,
  visit_type TEXT NOT NULL CHECK (visit_type IN ('WALK_IN', 'APPOINTMENT')),
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL', 'URGENT')),
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'COMPLETED')),
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  arrival_type TEXT NOT NULL DEFAULT 'ON_TIME' CHECK (arrival_type IN ('EARLY', 'ON_TIME', 'LATE', 'WALK_IN'))
);

CREATE TABLE visit_services (
  id SERIAL PRIMARY KEY,
  visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  service_id INTEGER NOT NULL REFERENCES services(id),
  sequence_no INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('BLOCKED', 'WAITING', 'IN_PROGRESS', 'COMPLETED', 'MISSED')),
  queued_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  resource_id INTEGER REFERENCES resources(id)
);

CREATE TABLE activity_log (
  id SERIAL PRIMARY KEY,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_visit_services_status ON visit_services(status);
CREATE INDEX idx_visits_checked_in ON visits(checked_in_at);
CREATE INDEX idx_appointments_scheduled ON appointments(scheduled_at);
