CREATE SCHEMA IF NOT EXISTS oauth;


-- ============================================
-- Registered OAuth clients
-- ============================================

CREATE TABLE oauth.clients (

    client_id TEXT PRIMARY KEY,

    metadata JSONB NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);


-- ============================================
-- Authorization codes
-- ============================================

CREATE TABLE oauth.authorization_codes (

    code_hash TEXT PRIMARY KEY,

    client_id TEXT NOT NULL,

    user_id TEXT NOT NULL,

    grant_id TEXT,

    code_challenge TEXT NOT NULL,

    redirect_uri TEXT NOT NULL,

    scopes TEXT[],

    state TEXT,

    resource TEXT,

    expires_at TIMESTAMPTZ NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);


CREATE INDEX idx_oauth_codes_expires_at
ON oauth.authorization_codes (expires_at);


-- ============================================
-- Access tokens
-- ============================================

CREATE TABLE oauth.access_tokens (

    token_hash TEXT PRIMARY KEY,

    client_id TEXT NOT NULL,

    user_id TEXT,

    grant_id TEXT,

    scopes TEXT[] NOT NULL,

    resource TEXT,

    expires_at TIMESTAMPTZ NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);


CREATE INDEX idx_oauth_access_tokens_grant_id
ON oauth.access_tokens (grant_id);


CREATE INDEX idx_oauth_access_tokens_expires_at
ON oauth.access_tokens (expires_at);


CREATE INDEX idx_oauth_access_tokens_user_id
ON oauth.access_tokens (user_id);


-- ============================================
-- Refresh tokens
-- ============================================

CREATE TABLE oauth.refresh_tokens (

    token_hash TEXT PRIMARY KEY,

    client_id TEXT NOT NULL,

    user_id TEXT,

    grant_id TEXT,

    scopes TEXT[] NOT NULL,

    resource TEXT,

    expires_at TIMESTAMPTZ NOT NULL,

    consumed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);


CREATE INDEX idx_oauth_refresh_tokens_grant_id
ON oauth.refresh_tokens (grant_id);


CREATE INDEX idx_oauth_refresh_tokens_expires_at
ON oauth.refresh_tokens (expires_at);


CREATE INDEX idx_oauth_refresh_tokens_user_id
ON oauth.refresh_tokens (user_id);


-- ============================================
-- Client ID Metadata Documents (CIMD)
-- ============================================

CREATE TABLE oauth.client_metadata_documents (

    client_id TEXT PRIMARY KEY,

    metadata JSONB NOT NULL,

    expires_at TIMESTAMPTZ NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);


CREATE INDEX idx_oauth_cimd_expires_at
ON oauth.client_metadata_documents (expires_at);


-- ============================================
-- Revoked authorization grants
-- ============================================

CREATE TABLE oauth.revoked_grants (

    grant_id TEXT PRIMARY KEY,

    revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_oauth_revoked_grant_id
        CHECK (grant_id <> '')

);