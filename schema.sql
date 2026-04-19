-- ═══════════════════════════════════════════════════════════════
-- WorkSpace — PostgreSQL Database Schema
--
-- Design philosophy:
--   • UUIDs as primary keys (globally unique, safe to expose in URLs)
--   • Soft delete not used here for simplicity — hard delete with CASCADE
--   • JSONB for table block data (flexible, indexed)
--   • Recursive page nesting via self-referential parent_id
--   • position INTEGER for block/page ordering (gapless after reorder)
-- ═══════════════════════════════════════════════════════════════

-- Enable the pgcrypto extension so we can use gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ───────────────────────────────────────────
-- USERS
-- ───────────────────────────────────────────
-- Stores account credentials. The password is NEVER stored in plain text —
-- bcrypt hashes are stored instead (the hash contains the salt).
CREATE TABLE IF NOT EXISTS users (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(255)  NOT NULL,
  email         VARCHAR(320)  NOT NULL,          -- 320 is the RFC max email length
  password_hash VARCHAR(60)   NOT NULL,          -- bcrypt always produces 60-char output
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  CONSTRAINT users_email_unique UNIQUE (email),
  CONSTRAINT users_email_format CHECK (email LIKE '%@%')  -- lightweight sanity check
);

-- Speeds up login lookups (called on every sign-in)
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);

-- ───────────────────────────────────────────
-- PAGES
-- ───────────────────────────────────────────
-- Pages support unlimited nesting via the self-referential parent_id.
-- A NULL parent_id means it's a root-level page (sits at the workspace top level).
-- Position determines ordering among siblings (pages with the same parent_id).
CREATE TABLE IF NOT EXISTS pages (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Self-referential FK for nesting: a page points to its parent page.
  -- ON DELETE SET NULL: if the parent is deleted, children become root pages
  --   rather than being silently deleted (use the recursive CTE in the
  --   delete route if you want to delete the whole subtree instead).
  parent_id     UUID          REFERENCES pages(id) ON DELETE SET NULL,

  title         VARCHAR(500)  NOT NULL DEFAULT 'Untitled',
  emoji         VARCHAR(10)   NOT NULL DEFAULT '📄',

  -- position: integer ordering within siblings (0-indexed, gapless after reorder)
  position      INTEGER       NOT NULL DEFAULT 0,

  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  CONSTRAINT pages_position_non_negative CHECK (position >= 0)
);

-- Critical for listing all pages of a user (called on every workspace load)
CREATE INDEX IF NOT EXISTS idx_pages_user_id   ON pages (user_id);

-- Used by the recursive CTE when building the page tree
CREATE INDEX IF NOT EXISTS idx_pages_parent_id ON pages (parent_id);

-- Used for ordered listing of siblings
CREATE INDEX IF NOT EXISTS idx_pages_user_position ON pages (user_id, parent_id, position);

-- ───────────────────────────────────────────
-- BLOCKS
-- ───────────────────────────────────────────
-- Every content element inside a page is a block.
-- Blocks are stored separately from pages so they can be:
--   (a) lazy-loaded  — fetch blocks only when the page opens
--   (b) individually auto-saved  — one small PATCH per block change
--   (c) reordered efficiently  — UPDATE position without touching content
--
-- Block types:  text | h1 | h2 | h3 | bullet | numbered | todo
--               divider | image | table
CREATE TABLE IF NOT EXISTS blocks (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id       UUID          NOT NULL REFERENCES pages(id) ON DELETE CASCADE,

  -- Block type discriminator (validated at the application layer too)
  type          VARCHAR(20)   NOT NULL,

  -- content stores HTML for rich-text blocks.
  -- For image blocks: content stores the URL or base64 data URI.
  -- For dividers: content is empty.
  -- For tables: content is empty, table_data stores the rows as JSONB.
  content       TEXT          NOT NULL DEFAULT '',

  -- For todo blocks: checked state
  checked       BOOLEAN       NOT NULL DEFAULT FALSE,

  -- For table blocks: JSONB array of arrays  [[header1, header2], [r1c1, r1c2], ...]
  -- Using JSONB (not JSON) so Postgres can index and query inside it if needed later.
  table_data    JSONB         DEFAULT NULL,

  -- Ordering within the page (0-indexed, gapless after reorder API call)
  position      INTEGER       NOT NULL DEFAULT 0,

  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  CONSTRAINT blocks_type_valid CHECK (
    type IN ('text','h1','h2','h3','bullet','numbered','todo','divider','image','table')
  ),
  CONSTRAINT blocks_position_non_negative CHECK (position >= 0)
);

-- Critical hot path: fetching all blocks for a given page
CREATE INDEX IF NOT EXISTS idx_blocks_page_id_position ON blocks (page_id, position ASC);

-- ───────────────────────────────────────────
-- AUTO-UPDATED updated_at TRIGGER
-- ───────────────────────────────────────────
-- Rather than relying on the application to set updated_at, the database
-- does it automatically. This is more reliable and keeps the routes simpler.

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply the trigger to every table that has an updated_at column
CREATE OR REPLACE TRIGGER users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER pages_updated_at
  BEFORE UPDATE ON pages
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER blocks_updated_at
  BEFORE UPDATE ON blocks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ───────────────────────────────────────────
-- SEED DATA (development only — delete before production)
-- ───────────────────────────────────────────
-- Password for both seed users is: "password123"
-- The hash was generated with bcrypt, cost factor 12.

DO $$
DECLARE
  user1_id UUID := gen_random_uuid();
  page1_id UUID := gen_random_uuid();
  page2_id UUID := gen_random_uuid();
  page3_id UUID := gen_random_uuid();
BEGIN
  -- Seed user
  INSERT INTO users (id, name, email, password_hash) VALUES
    (user1_id, 'Alice', 'alice@example.com',
     '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj5Ix4S6QLuS')
  ON CONFLICT DO NOTHING;

  -- Seed root pages
  INSERT INTO pages (id, user_id, title, emoji, parent_id, position) VALUES
    (page1_id, user1_id, 'Getting Started', '👋', NULL, 0),
    (page2_id, user1_id, 'My Projects',     '📁', NULL, 1)
  ON CONFLICT DO NOTHING;

  -- Seed nested page
  INSERT INTO pages (id, user_id, title, emoji, parent_id, position) VALUES
    (page3_id, user1_id, 'Project Alpha', '🚀', page2_id, 0)
  ON CONFLICT DO NOTHING;

  -- Seed blocks for Getting Started page
  INSERT INTO blocks (page_id, type, content, position) VALUES
    (page1_id, 'h1',     'Welcome to WorkSpace ✨',                         0),
    (page1_id, 'text',   'Your personal workspace for notes and projects.', 1),
    (page1_id, 'h2',     'Quick Start',                                     2),
    (page1_id, 'bullet', 'Press / to open the command menu',                3),
    (page1_id, 'bullet', 'Select text to format it',                        4),
    (page1_id, 'todo',   'Create your first page', 5)
  ON CONFLICT DO NOTHING;
END $$;

-- ───────────────────────────────────────────
-- FUTURE: SESSIONS TABLE (if switching from JWT to server-side sessions)
-- ───────────────────────────────────────────
-- CREATE TABLE IF NOT EXISTS sessions (
--   id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
--   user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
--   token_hash VARCHAR(64) NOT NULL UNIQUE,  -- SHA-256 of the session token
--   expires_at TIMESTAMPTZ NOT NULL,
--   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
-- );
-- CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions (token_hash);
-- CREATE INDEX IF NOT EXISTS idx_sessions_user  ON sessions (user_id);
