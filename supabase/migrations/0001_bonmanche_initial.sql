-- BONMANCHE - People & Attendance: skema Supabase PostgreSQL + RLS

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Outlets
CREATE TABLE IF NOT EXISTS outlets (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  geofence_radius_meters INTEGER NOT NULL DEFAULT 100 CHECK (geofence_radius_meters >= 15),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Shifts
CREATE TABLE IF NOT EXISTS shifts (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  start_time TEXT NOT NULL CHECK (start_time ~ '^\d{2}:\d{2}$'),
  end_time TEXT NOT NULL CHECK (end_time ~ '^\d{2}:\d{2}$'),
  grace_period_minutes INTEGER NOT NULL DEFAULT 10 CHECK (grace_period_minutes >= 0),
  early_departure_threshold_minutes INTEGER NOT NULL DEFAULT 15 CHECK (early_departure_threshold_minutes >= 0),
  is_overnight BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Employees
CREATE TABLE IF NOT EXISTS employees (
  id SERIAL PRIMARY KEY,
  employee_code TEXT NOT NULL UNIQUE,
  auth_uid TEXT UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  position TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Operations',
  role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (role IN ('ADMIN', 'EMPLOYEE')),
  outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
  shift_id INTEGER REFERENCES shifts(id) ON DELETE SET NULL,
  employment_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ACTIVE', 'PROBATION', 'ON_LEAVE', 'INACTIVE')),
  hire_date TEXT NOT NULL CHECK (hire_date ~ '^\d{4}-\d{2}-\d{2}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_outlet ON employees(outlet_id);
CREATE INDEX IF NOT EXISTS idx_employees_role ON employees(role);
CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(employment_status);

-- 4. Scanner Devices (stores SHA-256 hash of device key only)
CREATE TABLE IF NOT EXISTS scanner_devices (
  id SERIAL PRIMARY KEY,
  device_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ,
  registered_by INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scanner_devices_outlet ON scanner_devices(outlet_id);

-- 5. Dynamic Single-Use QR Tokens (stores SHA-256 hash of token payload only)
CREATE TABLE IF NOT EXISTS qr_tokens (
  id SERIAL PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  token_ref TEXT NOT NULL UNIQUE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by_device_id INTEGER REFERENCES scanner_devices(id) ON DELETE SET NULL,
  used_by_employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_tokens_employee_expires ON qr_tokens(employee_id, expires_at);

-- 6. Attendance Records
CREATE TABLE IF NOT EXISTS attendance_records (
  id SERIAL PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE RESTRICT,
  shift_id INTEGER REFERENCES shifts(id) ON DELETE SET NULL,
  work_date TEXT NOT NULL CHECK (work_date ~ '^\d{4}-\d{2}-\d{2}$'),
  check_in_at TIMESTAMPTZ NOT NULL,
  check_out_at TIMESTAMPTZ,
  check_in_lat DOUBLE PRECISION,
  check_in_lng DOUBLE PRECISION,
  check_out_lat DOUBLE PRECISION,
  check_out_lng DOUBLE PRECISION,
  check_in_distance_meters INTEGER,
  check_out_distance_meters INTEGER,
  check_in_device_id INTEGER REFERENCES scanner_devices(id) ON DELETE SET NULL,
  check_out_device_id INTEGER REFERENCES scanner_devices(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'PRESENT' CHECK (status IN ('PRESENT', 'LATE', 'EARLY_DEPARTURE', 'COMPLETED', 'CORRECTED')),
  late_minutes INTEGER NOT NULL DEFAULT 0,
  early_departure_minutes INTEGER NOT NULL DEFAULT 0,
  work_minutes INTEGER,
  notes TEXT,
  corrected_by INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  corrected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_attendance_checkout_after_checkin CHECK (check_out_at IS NULL OR check_out_at >= check_in_at)
);

CREATE INDEX IF NOT EXISTS idx_attendance_work_date ON attendance_records(work_date);
CREATE INDEX IF NOT EXISTS idx_attendance_employee_date ON attendance_records(employee_id, work_date);
CREATE INDEX IF NOT EXISTS idx_attendance_outlet_date ON attendance_records(outlet_id, work_date);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_open_attendance_per_employee ON attendance_records(employee_id) WHERE check_out_at IS NULL;

-- 7. Immutable Attendance Scan Events Log
CREATE TABLE IF NOT EXISTS attendance_events (
  id SERIAL PRIMARY KEY,
  employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
  scanner_device_id INTEGER REFERENCES scanner_devices(id) ON DELETE SET NULL,
  attendance_record_id INTEGER REFERENCES attendance_records(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('CHECK_IN', 'CHECK_OUT', 'REJECTED')),
  result TEXT NOT NULL CHECK (result IN ('SUCCESS', 'FAILURE')),
  reason_code TEXT NOT NULL,
  message TEXT NOT NULL,
  distance_meters INTEGER,
  recorded_lat DOUBLE PRECISION,
  recorded_lng DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_events_created ON attendance_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_events_outlet ON attendance_events(outlet_id);

-- 8. System Settings
CREATE TABLE IF NOT EXISTS system_settings (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  qr_ttl_seconds INTEGER NOT NULL DEFAULT 30 CHECK (qr_ttl_seconds BETWEEN 15 AND 120),
  duplicate_cooldown_seconds INTEGER NOT NULL DEFAULT 20 CHECK (duplicate_cooldown_seconds BETWEEN 5 AND 300),
  default_geofence_meters INTEGER NOT NULL DEFAULT 100 CHECK (default_geofence_meters BETWEEN 15 AND 5000),
  default_grace_period_minutes INTEGER NOT NULL DEFAULT 10 CHECK (default_grace_period_minutes BETWEEN 0 AND 120),
  enforce_geofence BOOLEAN NOT NULL DEFAULT TRUE,
  enforce_outlet_match BOOLEAN NOT NULL DEFAULT TRUE,
  allow_multiple_cycles_per_day BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO system_settings (key) VALUES ('attendance_config') ON CONFLICT (key) DO NOTHING;

-- 9. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor_employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

-- 10. Shift Planner Assignments (weekly roster)
CREATE TABLE IF NOT EXISTS shift_assignments (
  id SERIAL PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  shift_id INTEGER REFERENCES shifts(id) ON DELETE SET NULL,
  work_date TEXT NOT NULL CHECK (work_date ~ '^\d{4}-\d{2}-\d{2}$'),
  assignment_type TEXT NOT NULL DEFAULT 'SHIFT' CHECK (assignment_type IN ('SHIFT', 'OFF')),
  notes TEXT,
  created_by INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_shift_assignment_emp_date ON shift_assignments(employee_id, work_date);
CREATE INDEX IF NOT EXISTS idx_shift_assignments_outlet_date ON shift_assignments(outlet_id, work_date);
CREATE INDEX IF NOT EXISTS idx_shift_assignments_date ON shift_assignments(work_date);

-- Profil login dan RLS. Server menulis data; dari sisi klien hanya baca sesuai peran.
create table profiles (
 id uuid primary key references auth.users on delete cascade,
 employee_id int unique references employees on delete set null,
 email text not null unique, full_name text,
 role text not null default 'employee' check (role in ('admin','employee')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create function public.handle_new_bonmanche_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.profiles (id, email, full_name) values (new.id, lower(new.email),
  coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email,'@',1))) on conflict (id) do nothing;
 return new;
end $$;
create trigger on_auth_user_created_bonmanche after insert on auth.users for each row execute function public.handle_new_bonmanche_user();

create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
 select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;
create function public.current_profile_employee_id() returns int language sql stable security definer set search_path = '' as $$
 select employee_id from public.profiles where id = auth.uid() $$;
revoke execute on function public.handle_new_bonmanche_user() from public, anon, authenticated;
revoke execute on function public.is_admin(), public.current_profile_employee_id() from public, anon;
grant execute on function public.is_admin(), public.current_profile_employee_id() to authenticated;

do $$ declare t text; begin
 foreach t in array array['outlets','shifts','employees','scanner_devices','qr_tokens','attendance_records','attendance_events','system_settings','audit_logs','shift_assignments','profiles'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('create policy admin_read on public.%I for select to authenticated using (public.is_admin())', t);
 end loop;
end $$;

create policy self_read on profiles for select to authenticated using (id = auth.uid());
create policy self_read on employees for select to authenticated using (id = public.current_profile_employee_id());
create policy self_read on attendance_records for select to authenticated using (employee_id = public.current_profile_employee_id());
create policy self_read on shift_assignments for select to authenticated using (employee_id = public.current_profile_employee_id());
create policy read_all on shifts for select to authenticated using (true);
create policy own_outlet on outlets for select to authenticated using (
 id = (select outlet_id from public.employees where id = public.current_profile_employee_id()));
