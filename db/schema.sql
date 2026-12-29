CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  eitaa_user_id BIGINT UNIQUE NOT NULL,
  first_name TEXT,
  last_name TEXT,
  allows_write_to_pm BOOLEAN DEFAULT false,
  notifications_enabled BOOLEAN DEFAULT true,
  welcomed_at TIMESTAMPTZ,
  last_device_id TEXT,
  consent_accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS consent_accepted_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS creators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  bio TEXT,
  category TEXT NOT NULL,
  eitaa_channel_url TEXT NOT NULL,
  avatar_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verification_note TEXT NULL,
  accepted_terms_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE creators ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE creators ADD COLUMN IF NOT EXISTS verification_note TEXT NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'creators_verification_status_check'
  ) THEN
    ALTER TABLE creators
      ADD CONSTRAINT creators_verification_status_check
      CHECK (verification_status IN ('pending', 'verified', 'rejected'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  price_toman BIGINT NOT NULL CHECK (price_toman >= 0),
  duration_days INT DEFAULT 30 CHECK (duration_days > 0),
  sort_order INT DEFAULT 0,
  is_active BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  access_type TEXT NOT NULL CHECK (access_type IN ('free', 'tier', 'single')),
  min_tier_id UUID NULL REFERENCES tiers(id) ON DELETE SET NULL,
  single_price_toman BIGINT NULL CHECK (single_price_toman IS NULL OR single_price_toman >= 0),
  title TEXT NOT NULL,
  teaser_md TEXT NOT NULL,
  body_md TEXT NOT NULL,
  attachment_url TEXT NULL,
  attachment_name TEXT NULL,
  cover_image_url TEXT NULL,
  media_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_url TEXT NULL,
  content_category TEXT NOT NULL DEFAULT 'article' CHECK (content_category IN ('educational', 'shop', 'article', 'podcast', 'recipe', 'behind_scenes')),
  moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('pending_review', 'approved', 'rejected')),
  moderation_note TEXT NULL,
  is_screen_protected BOOLEAN DEFAULT true,
  likes_count INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Idempotent column upgrades for existing installations
ALTER TABLE posts ADD COLUMN IF NOT EXISTS cover_image_url TEXT NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS media_images JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS video_url TEXT NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS content_category TEXT NOT NULL DEFAULT 'article';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS moderation_note TEXT NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'posts_content_category_check'
  ) THEN
    ALTER TABLE posts
      ADD CONSTRAINT posts_content_category_check
      CHECK (content_category IN ('educational', 'shop', 'article', 'podcast', 'recipe', 'behind_scenes'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'posts_moderation_status_check'
  ) THEN
    ALTER TABLE posts
      ADD CONSTRAINT posts_moderation_status_check
      CHECK (moderation_status IN ('pending_review', 'approved', 'rejected'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  tier_id UUID NOT NULL REFERENCES tiers(id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('tier', 'post', 'tip')),
  target_id UUID NULL,
  gross_amount_toman BIGINT NOT NULL CHECK (gross_amount_toman >= 0),
  discount_amount_toman BIGINT DEFAULT 0 CHECK (discount_amount_toman >= 0),
  net_amount_toman BIGINT NOT NULL CHECK (net_amount_toman >= 0),
  coupon_code TEXT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed')),
  gateway_ref TEXT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS post_unlocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, post_id)
);

CREATE TABLE IF NOT EXISTS post_likes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE IF NOT EXISTS coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  creator_id UUID NULL REFERENCES creators(id) ON DELETE CASCADE,
  discount_percent INT NOT NULL CHECK (discount_percent BETWEEN 1 AND 100),
  max_uses INT NOT NULL CHECK (max_uses > 0),
  used_count INT DEFAULT 0 CHECK (used_count >= 0),
  expires_at TIMESTAMPTZ NULL,
  is_active BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS analytics_events (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  event_name TEXT NOT NULL,
  meta_json JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT UNIQUE NOT NULL,
  username TEXT NOT NULL,
  ip_address TEXT,
  user_agent_hash TEXT NOT NULL,
  csrf_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_login_attempts (
  id BIGSERIAL PRIMARY KEY,
  ip_address TEXT NOT NULL,
  username TEXT,
  succeeded BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NULL,
  target_id TEXT NULL,
  ip_address TEXT NULL,
  meta_json JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS moderation_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  creator_id UUID NULL REFERENCES creators(id) ON DELETE SET NULL,
  source TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('blocked', 'flagged')),
  reason_code TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('high', 'medium', 'low')),
  matched_category TEXT NOT NULL,
  excerpt TEXT NULL,
  ip_address TEXT NULL,
  meta_json JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS uploaded_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS content_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('post', 'creator')),
  target_id UUID NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_creators_owner_user_id ON creators(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_creators_verification_status ON creators(verification_status);
CREATE INDEX IF NOT EXISTS idx_tiers_creator_id ON tiers(creator_id);
CREATE INDEX IF NOT EXISTS idx_posts_creator_id_created_at ON posts(creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_content_category ON posts(content_category);
CREATE INDEX IF NOT EXISTS idx_posts_moderation_status ON posts(moderation_status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_creator_status ON subscriptions(user_id, creator_id, status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_expires_at ON subscriptions(expires_at);
CREATE INDEX IF NOT EXISTS idx_orders_user_id_created_at ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_post_unlocks_user_post ON post_unlocks(user_id, post_id);
CREATE INDEX IF NOT EXISTS idx_post_likes_post_id ON post_likes(post_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_name_created ON analytics_events(event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_token_hash ON admin_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_admin_login_attempts_ip_created ON admin_login_attempts(ip_address, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_logs_created ON moderation_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_logs_user_created ON moderation_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_uploaded_files_user_id ON uploaded_files(user_id);
CREATE INDEX IF NOT EXISTS idx_content_reports_status_created ON content_reports(status, created_at DESC);
