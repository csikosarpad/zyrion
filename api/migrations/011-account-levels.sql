CREATE TABLE zyrion_account_levels (
    account_id BIGINT UNSIGNED NOT NULL,
    difficulty VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    level_id BIGINT UNSIGNED NOT NULL,
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    claims_json MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    official_run_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    PRIMARY KEY (account_id, difficulty, level_id),
    CONSTRAINT zyrion_account_levels_difficulty_fk FOREIGN KEY (account_id, difficulty)
        REFERENCES zyrion_account_difficulties (account_id, difficulty) ON DELETE CASCADE
) ENGINE=InnoDB;
