CREATE TABLE zyrion_account_equipment (
    account_id BIGINT UNSIGNED NOT NULL,
    equipment_json TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    PRIMARY KEY (account_id),
    CONSTRAINT zyrion_account_equipment_account_fk FOREIGN KEY (account_id)
        REFERENCES zyrion_accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;
