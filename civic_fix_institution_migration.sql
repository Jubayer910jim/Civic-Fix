-- Institution access and citizen-confirmed resolution workflow.
-- Create one account per institution; never store plaintext passwords.
-- Provision an account by inserting its institution_id, email, full_name, and
-- a bcrypt hash in password_hash (generate with bcryptjs.hash(password, 12)).
-- institution_id must reference an existing row in institutions.

CREATE TABLE IF NOT EXISTS institutions (
    institution_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    institution_name VARCHAR(150) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- The admin forwarding action stores the selected institution on each report.
-- Existing Civic Fix databases may not have this column yet.
ALTER TABLE reports
    ADD COLUMN assigned_institution_id INT UNSIGNED NULL,
    ADD KEY idx_reports_assigned_institution (assigned_institution_id);

-- The portal uses statuses such as forwarded, reopened, and on_hold. Older
-- databases may define status as an ENUM that rejects those values.
ALTER TABLE reports
    MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'pending';
CREATE TABLE IF NOT EXISTS institution_accounts (
    account_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    institution_id INT UNSIGNED NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    account_status ENUM('active','disabled') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_institution_accounts_institution (institution_id)
);

CREATE TABLE IF NOT EXISTS institution_report_workflow (
    report_id INT UNSIGNED NOT NULL PRIMARY KEY,
    assigned_at DATETIME NOT NULL,
    due_at DATETIME NOT NULL,
    priority VARCHAR(30) NOT NULL DEFAULT 'medium',
    resolution_note TEXT NULL,
    resolution_submitted_at DATETIME NULL,
    citizen_decision ENUM('pending','accepted','rejected') NULL,
    citizen_decided_at DATETIME NULL,
    KEY idx_institution_workflow_due (due_at),
    KEY idx_institution_workflow_decision (citizen_decision)
);
