-- Add SnapTrade user secret for legacy SQLite DBs where users was created
-- before this column existed (new installs get it from 002_create_users.sql).
ALTER TABLE users ADD COLUMN snaptrade_user_secret VARCHAR(255);
