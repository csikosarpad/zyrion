CREATE TABLE zyrion_reward_rules_archive (
    content_hash BINARY(32) NOT NULL,
    rules_json BLOB NOT NULL,
    PRIMARY KEY (content_hash)
) ENGINE=InnoDB;
