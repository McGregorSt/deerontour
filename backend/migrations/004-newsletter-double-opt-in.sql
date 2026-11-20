ALTER TABLE newsletter_subscribers
  ADD COLUMN IF NOT EXISTS confirmation_token_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS confirmation_last_sent_at TIMESTAMPTZ;

ALTER TABLE newsletter_subscribers
  DROP CONSTRAINT IF EXISTS newsletter_subscribers_status_check;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'newsletter_subscribers_status_check'
      AND conrelid = 'newsletter_subscribers'::regclass
  ) THEN
    ALTER TABLE newsletter_subscribers
      ADD CONSTRAINT newsletter_subscribers_status_check
      CHECK (status IN ('pending', 'active', 'confirmed', 'unsubscribed'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS newsletter_subscribers_confirmation_token_hash_unique
  ON newsletter_subscribers (confirmation_token_hash)
  WHERE confirmation_token_hash IS NOT NULL;
