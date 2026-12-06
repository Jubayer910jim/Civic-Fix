-- Citizen report activity notifications and Expo push-token registration.
-- Run once with the civic_fix database selected in phpMyAdmin.

CREATE TABLE IF NOT EXISTS citizen_push_tokens (
    token_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT(10) UNSIGNED NOT NULL,
    expo_push_token VARCHAR(255) NOT NULL,
    platform VARCHAR(20) NOT NULL DEFAULT 'android',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_citizen_push_token (expo_push_token),
    KEY idx_citizen_push_user (user_id),
    CONSTRAINT fk_citizen_push_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS citizen_notifications (
    notification_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT(10) UNSIGNED NOT NULL,
    report_id INT(10) UNSIGNED NULL,
    event_type VARCHAR(40) NOT NULL,
    title VARCHAR(160) NOT NULL,
    body VARCHAR(500) NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_citizen_notifications_user (user_id, created_at),
    KEY idx_citizen_notifications_report (report_id),
    CONSTRAINT fk_citizen_notifications_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_citizen_notifications_report FOREIGN KEY (report_id) REFERENCES reports(report_id) ON DELETE CASCADE
);
