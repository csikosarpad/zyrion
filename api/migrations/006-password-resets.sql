CREATE TABLE zyrion_password_resets (
    account_id BIGINT UNSIGNED NOT NULL,
    token_hash BINARY(32) NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (account_id),
    UNIQUE KEY zyrion_password_resets_token_hash (token_hash),
    CONSTRAINT zyrion_password_resets_account_fk
        FOREIGN KEY (account_id) REFERENCES zyrion_accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;
