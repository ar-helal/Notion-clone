// ─────────────────────────────────────────────────────────────
// routes/pages.js  —  Page CRUD (with nesting support)
//
// GET    /api/pages           List all user's pages (tree structure)
// POST   /api/pages           Create a new page (optionally nested)
// GET    /api/pages/:id       Get a single page with its blocks
// PATCH  /api/pages/:id       Update page title / emoji / parentId
// DELETE /api/pages/:id       Delete page and all descendants + blocks
// ─────────────────────────────────────────────────────────────
const router = require("express").Router();
const { body, param, validationResult } = require("express-validator");
const { authenticate } = require("../middleware/auth");

// All page routes require authentication
router.use(authenticate);

// ── Ownership guard helper ───────────────────────────────────
// Before modifying/reading a page, confirm the authenticated user owns it.
// Returns the page row, or sends a 403/404 response.
async function ownedPage(req, res, pageId) {
  const { rows } = await req.db.query(
    "SELECT * FROM pages WHERE id = $1 AND user_id = $2",
    [pageId, req.userId]
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Page not found" });
    return null;
  }
  return rows[0];
}

// ─────────────────────────────────────────────
// GET /api/pages
// Returns all pages for the current user as a flat array.
// The client builds the tree from parentId relationships.
// ─────────────────────────────────────────────
router.get("/", async (req, res) => {
  try {
    const { rows } = await req.db.query(
      `SELECT id, title, emoji, parent_id, position, created_at, updated_at
       FROM pages
       WHERE user_id = $1
       ORDER BY parent_id NULLS FIRST, position ASC, created_at ASC`,
      [req.userId]
    );
    res.json({ pages: rows });
  } catch (err) {
    console.error("List pages error:", err);
    res.status(500).json({ error: "Could not fetch pages" });
  }
});

// ─────────────────────────────────────────────
// POST /api/pages
// Creates a new page. If parentId is supplied, the page is nested
// under that parent (which must also belong to the current user).
// ─────────────────────────────────────────────
router.post(
  "/",
  [
    body("title").optional().trim().isLength({ max: 500 }),
    body("emoji").optional().trim().isLength({ max: 10 }),
    body("parentId").optional().isUUID().withMessage("parentId must be a UUID"),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    const { title = "Untitled", emoji = "📄", parentId = null } = req.body;

    try {
      // If a parentId was provided, verify the parent belongs to this user.
      // This prevents users from nesting pages under another user's pages.
      if (parentId) {
        const parent = await ownedPage(req, res, parentId);
        if (!parent) return; // ownedPage already sent the 404
      }

      // Determine the next position among siblings
      const { rows: siblings } = await req.db.query(
        "SELECT COUNT(*) AS cnt FROM pages WHERE user_id = $1 AND parent_id IS NOT DISTINCT FROM $2",
        [req.userId, parentId]
      );
      const position = parseInt(siblings[0].cnt, 10);

      const { rows } = await req.db.query(
        `INSERT INTO pages (user_id, title, emoji, parent_id, position)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, title, emoji, parent_id, position, created_at`,
        [req.userId, title, emoji, parentId, position]
      );

      res.status(201).json({ page: rows[0] });
    } catch (err) {
      console.error("Create page error:", err);
      res.status(500).json({ error: "Could not create page" });
    }
  }
);

// ─────────────────────────────────────────────
// GET /api/pages/:id
// Returns the page metadata plus all of its blocks, ordered by position.
// ─────────────────────────────────────────────
router.get("/:id", param("id").isUUID(), async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

  try {
    const page = await ownedPage(req, res, req.params.id);
    if (!page) return;

    // Fetch blocks in one query — the client doesn't need a second round-trip
    const { rows: blocks } = await req.db.query(
      `SELECT id, type, content, position, checked, table_data
       FROM blocks
       WHERE page_id = $1
       ORDER BY position ASC`,
      [page.id]
    );

    res.json({ page, blocks });
  } catch (err) {
    console.error("Get page error:", err);
    res.status(500).json({ error: "Could not fetch page" });
  }
});

// ─────────────────────────────────────────────
// PATCH /api/pages/:id
// Partial update — title, emoji, or parentId (re-parent / move).
// Position reordering is handled separately for clarity.
// ─────────────────────────────────────────────
router.patch(
  "/:id",
  [
    param("id").isUUID(),
    body("title").optional().trim().isLength({ max: 500 }),
    body("emoji").optional().trim().isLength({ max: 10 }),
    body("parentId").optional({ nullable: true }).isUUID(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    try {
      const page = await ownedPage(req, res, req.params.id);
      if (!page) return;

      // Build SET clause dynamically — only update provided fields
      const updates = {};
      if (req.body.title   !== undefined) updates.title     = req.body.title;
      if (req.body.emoji   !== undefined) updates.emoji     = req.body.emoji;
      if (req.body.parentId !== undefined) updates.parent_id = req.body.parentId;

      if (Object.keys(updates).length === 0) {
        return res.status(422).json({ error: "No valid fields to update" });
      }

      // Guard against circular nesting (a page cannot become its own descendant)
      if (updates.parent_id) {
        const isDescendant = await checkIsDescendant(req.db, req.userId, updates.parent_id, page.id);
        if (isDescendant) {
          return res.status(400).json({ error: "Cannot create circular page nesting" });
        }
      }

      const keys   = Object.keys(updates);
      const values = Object.values(updates);
      const setStr = keys.map((k, i) => `${k} = $${i + 1}`).join(", ");

      const { rows } = await req.db.query(
        `UPDATE pages SET ${setStr}, updated_at = NOW()
         WHERE id = $${keys.length + 1} AND user_id = $${keys.length + 2}
         RETURNING id, title, emoji, parent_id, position, updated_at`,
        [...values, page.id, req.userId]
      );

      res.json({ page: rows[0] });
    } catch (err) {
      console.error("Update page error:", err);
      res.status(500).json({ error: "Could not update page" });
    }
  }
);

// ─────────────────────────────────────────────
// DELETE /api/pages/:id
// Deletes the page and all its descendants recursively,
// plus all blocks belonging to those pages.
// Using a recursive CTE to gather all descendant IDs first.
// ─────────────────────────────────────────────
router.delete("/:id", param("id").isUUID(), async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

  try {
    const page = await ownedPage(req, res, req.params.id);
    if (!page) return;

    // Recursive CTE finds all descendant page IDs owned by this user
    await req.db.query(
      `WITH RECURSIVE descendants AS (
         SELECT id FROM pages WHERE id = $1 AND user_id = $2
         UNION ALL
         SELECT p.id FROM pages p
         INNER JOIN descendants d ON p.parent_id = d.id
         WHERE p.user_id = $2
       )
       DELETE FROM pages WHERE id IN (SELECT id FROM descendants)`,
      [page.id, req.userId]
    );
    // Blocks are deleted via ON DELETE CASCADE on the foreign key

    res.json({ message: "Page and all sub-pages deleted" });
  } catch (err) {
    console.error("Delete page error:", err);
    res.status(500).json({ error: "Could not delete page" });
  }
});

// ─────────────────────────────────────────────
// HELPER: Check if `targetId` is a descendant of `ancestorId`
// Used to prevent circular re-parenting.
// ─────────────────────────────────────────────
async function checkIsDescendant(db, userId, targetId, ancestorId) {
  const { rows } = await db.query(
    `WITH RECURSIVE descendants AS (
       SELECT id FROM pages WHERE id = $1 AND user_id = $2
       UNION ALL
       SELECT p.id FROM pages p
       INNER JOIN descendants d ON p.parent_id = d.id
       WHERE p.user_id = $2
     )
     SELECT 1 FROM descendants WHERE id = $3 LIMIT 1`,
    [ancestorId, userId, targetId]
  );
  return rows.length > 0;
}

module.exports = router;
