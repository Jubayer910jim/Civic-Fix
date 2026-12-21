-- Run once against the Civic Fix database (Aiven if that is your configured database).
-- Adds optional image storage to direct messages; existing text messages remain unchanged.
ALTER TABLE civic_messages
    ADD COLUMN IF NOT EXISTS image_url VARCHAR(500) NULL AFTER message_text;
