CREATE TABLE IF NOT EXISTS campusnav_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name VARCHAR(100) NOT NULL,
    email VARCHAR(254) NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT campusnav_users_email_unique UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS campusnav_sessions (
    token_hash CHAR(64) PRIMARY KEY
        CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    user_id UUID NOT NULL REFERENCES campusnav_users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS campusnav_sessions_user_id_idx
    ON campusnav_sessions (user_id);
CREATE INDEX IF NOT EXISTS campusnav_sessions_expires_at_idx
    ON campusnav_sessions (expires_at);
