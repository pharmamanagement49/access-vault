-- Access Vault Database Schema (PostgreSQL)

CREATE TABLE IF NOT EXISTS app_users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(128),
    role VARCHAR(32) NOT NULL DEFAULT 'operator', -- admin | operator | viewer
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Physical C3-460 / access controller panels
CREATE TABLE IF NOT EXISTS controllers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    model VARCHAR(64) NOT NULL DEFAULT 'C3-460',
    ip_address VARCHAR(64) NOT NULL,
    port INTEGER NOT NULL DEFAULT 4370,
    serial_number VARCHAR(64),
    comm_key VARCHAR(32) DEFAULT '0',
    location VARCHAR(128),
    status VARCHAR(16) NOT NULL DEFAULT 'unknown', -- online | offline | unknown
    last_seen TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Each controller has up to 4 door/reader channels
CREATE TABLE IF NOT EXISTS doors (
    id SERIAL PRIMARY KEY,
    controller_id INTEGER NOT NULL REFERENCES controllers(id) ON DELETE CASCADE,
    channel_no INTEGER NOT NULL, -- 1-4 on C3-460
    name VARCHAR(128) NOT NULL,
    location VARCHAR(128),
    lock_state VARCHAR(16) NOT NULL DEFAULT 'unknown', -- locked | unlocked | unknown
    is_online BOOLEAN NOT NULL DEFAULT FALSE,
    unlock_duration_sec INTEGER NOT NULL DEFAULT 5,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(controller_id, channel_no)
);

-- Card/person holders who can access doors
CREATE TABLE IF NOT EXISTS access_persons (
    id SERIAL PRIMARY KEY,
    employee_code VARCHAR(64) UNIQUE,
    full_name VARCHAR(128) NOT NULL,
    card_number VARCHAR(64) UNIQUE,
    department VARCHAR(128),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Which person can access which door
CREATE TABLE IF NOT EXISTS door_permissions (
    id SERIAL PRIMARY KEY,
    person_id INTEGER NOT NULL REFERENCES access_persons(id) ON DELETE CASCADE,
    door_id INTEGER NOT NULL REFERENCES doors(id) ON DELETE CASCADE,
    valid_from DATE,
    valid_to DATE,
    UNIQUE(person_id, door_id)
);

-- Access/event log (swipe, remote open, alarm, tamper etc.)
CREATE TABLE IF NOT EXISTS access_events (
    id BIGSERIAL PRIMARY KEY,
    controller_id INTEGER REFERENCES controllers(id) ON DELETE SET NULL,
    door_id INTEGER REFERENCES doors(id) ON DELETE SET NULL,
    person_id INTEGER REFERENCES access_persons(id) ON DELETE SET NULL,
    event_type VARCHAR(64) NOT NULL, -- swipe_granted | swipe_denied | remote_open | forced_open | door_alarm | door_left_open | offline | online
    raw_code VARCHAR(32),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_door ON access_events(door_id);
CREATE INDEX IF NOT EXISTS idx_events_time ON access_events(occurred_at DESC);

-- Audit trail of manual actions taken from the dashboard
CREATE TABLE IF NOT EXISTS audit_log (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES app_users(id) ON DELETE SET NULL,
    action VARCHAR(64) NOT NULL,
    details TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
