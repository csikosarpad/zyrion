CREATE TABLE zyrion_account_settings (
    account_id BIGINT UNSIGNED NOT NULL,
    revision CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    settings_json TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    PRIMARY KEY (account_id),
    CONSTRAINT zyrion_account_settings_account_fk
        FOREIGN KEY (account_id) REFERENCES zyrion_accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;
