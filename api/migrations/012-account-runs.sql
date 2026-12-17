CREATE TABLE zyrion_account_runs (
    sequence BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    account_id BIGINT UNSIGNED NOT NULL,
    run_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    request_hash BINARY(32) NOT NULL,
    campaign_hash BINARY(32) NOT NULL,
    rules_hash BINARY(32) NOT NULL,
    result_json MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    PRIMARY KEY (sequence),
    UNIQUE KEY zyrion_account_runs_account_run (account_id, run_id),
    CONSTRAINT zyrion_account_runs_account_fk FOREIGN KEY (account_id)
        REFERENCES zyrion_accounts (id) ON DELETE CASCADE,
    CONSTRAINT zyrion_account_runs_campaign_fk FOREIGN KEY (campaign_hash)
        REFERENCES zyrion_campaign_archive (content_hash),
    CONSTRAINT zyrion_account_runs_rules_fk FOREIGN KEY (rules_hash)
        REFERENCES zyrion_reward_rules_archive (content_hash)
) ENGINE=InnoDB;
