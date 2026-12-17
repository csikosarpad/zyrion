CREATE TABLE zyrion_account_difficulties (
    account_id BIGINT UNSIGNED NOT NULL,
    difficulty VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    unlocked BOOLEAN NOT NULL DEFAULT FALSE,
    unlocked_level BIGINT UNSIGNED NOT NULL DEFAULT 1,
    PRIMARY KEY (account_id, difficulty),
    CONSTRAINT zyrion_account_difficulties_account_fk FOREIGN KEY (account_id)
        REFERENCES zyrion_accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;
