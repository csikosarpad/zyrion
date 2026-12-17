CREATE TABLE zyrion_account_economy (
    account_id BIGINT UNSIGNED NOT NULL,
    credits BIGINT UNSIGNED NOT NULL DEFAULT 0,
    xp BIGINT UNSIGNED NOT NULL DEFAULT 0,
    revision BINARY(16) NOT NULL,
    PRIMARY KEY (account_id),
    CONSTRAINT zyrion_account_economy_account_fk FOREIGN KEY (account_id)
        REFERENCES zyrion_accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;
