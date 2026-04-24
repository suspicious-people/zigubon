ALTER TABLE user_social_accounts
  ADD COLUMN IF NOT EXISTS provider_nickname VARCHAR(255);
