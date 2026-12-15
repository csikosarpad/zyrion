CREATE TABLE zyrion_login_rate_limits (
    scope TINYINT UNSIGNED NOT NULL,
    subject_key BINARY(32) NOT NULL,
    failures SMALLINT UNSIGNED NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    blocked_until BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (scope, subject_key),
    KEY zyrion_login_rate_limits_expiry (expires_at),
    CONSTRAINT zyrion_login_rate_limits_scope_check CHECK (scope IN (0, 1))
) ENGINE=InnoDB;
