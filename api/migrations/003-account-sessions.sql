CREATE TABLE zyrion_account_sessions (
    token_hash BINARY(32) NOT NULL,
    account_id BIGINT UNSIGNED NOT NULL,
    csrf_hash BINARY(32) NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    idle_expires_at BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (token_hash),
    KEY zyrion_account_sessions_idle_expiry (idle_expires_at),
    CONSTRAINT zyrion_account_sessions_account_fk
        FOREIGN KEY (account_id) REFERENCES zyrion_accounts (id) ON DELETE CASCADE,
    CONSTRAINT zyrion_account_sessions_expiry_check CHECK (idle_expires_at <= expires_at)
) ENGINE=InnoDB;
