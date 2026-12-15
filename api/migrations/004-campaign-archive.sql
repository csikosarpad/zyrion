CREATE TABLE zyrion_campaign_archive (
    content_hash BINARY(32) NOT NULL,
    levels_json MEDIUMBLOB NOT NULL,
    PRIMARY KEY (content_hash)
) ENGINE=InnoDB;
