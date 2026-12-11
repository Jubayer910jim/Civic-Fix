-- Run once with the civic_fix database selected.
-- Password recovery is separate from email_otps, used for registration and Google sign-in.
CREATE TABLE IF NOT EXISTS citizen_password_resets (
    reset_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id INT UNSIGNED NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
    verified_at DATETIME NULL,
    reset_token_hash CHAR(64) NULL,
    reset_token_expires_at DATETIME NULL,
    consumed_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (reset_id),
    UNIQUE KEY uq_citizen_password_reset_token (reset_token_hash),
    KEY idx_citizen_password_reset_user_created (user_id, created_at),
    KEY idx_citizen_password_reset_expiry (expires_at, consumed_at),
    CONSTRAINT fk_citizen_password_reset_user
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
