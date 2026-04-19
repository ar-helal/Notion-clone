// ─────────────────────────────────────────────────────────────
// routes/blocks.js  —  Block CRUD
//
// GET    /api/blocks?pageId=:id       All blocks for a page
// POST   /api/blocks                  Create a new block
// PATCH  /api/blocks/:id              Update a block's content / type
// DELETE /api/blocks/:id              Delete a block
// PATCH  /api/blocks/reorder          Bulk reorder blocks (drag & drop)
// ─────────────────────────────────────────────────────────────
const router = require("express").Router();
const { body, param, query, validationResult } = require("express-validator");
const { authenticate } = require("../middleware/auth");

// Every block route requires an authenticated user
router.use(authenticate);

// Valid block types (mirrors the frontend BLOCK_MENU)
const VALID_TYPES = ["text","h1","h2","h3","bullet","numbered","todo","divider","image","table"];

// ── Guard: ensure the page exists and belongs to this user ──
async function ownedPage(req, res, pageId) {
  const { rows } = await req.db.query(
    "SELECT id FROM pages WHERE id = $1 AND user_id = $2",
    [pageId, req.userId]
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Page not found or access denied" });
    return null;
  }
  return rows[0];
}

// ── Guard: ensure a specific block belongs to a page owned by this user ──
async function ownedBlock(req, res, blockId) {
  const { rows } = await req.db.query(
    `SELECT b.* FROM blocks b
     JOIN pages p ON p.id = b.page_id
     WHERE b.id = $1 AND p.user_id = $2`,
    [blockId, req.userId]
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Block not found or access denied" });
    return null;
  }
  return rows[0];
}

// ─────────────────────────────────────────────
// GET /api/blocks?pageId=:uuid
// Returns all blocks for a page in position order.
// You can also fetch blocks via GET /api/pages/:id which returns
// both the page and blocks together (saves one round-trip).
// ─────────────────────────────────────────────
router.get(
  "/",
  query("pageId").isUUID().withMessage("pageId query param must be a UUID"),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    try {
      const page = await ownedPage(req, res, req.query.pageId);
      if (!page) return;

      const { rows } = await req.db.query(
        `SELECT id, type, content, position, checked, table_data, created_at, updated_at
         FROM blocks
         WHERE page_id = $1
         ORDER BY position ASC`,
        [page.id]
      );
      res.json({ blocks: rows });
    } catch (err) {
      console.error("List blocks error:", err);
      res.status(500).json({ error: "Could not fetch blocks" });
    }
  }
);

// ─────────────────────────────────────────────
// POST /api/blocks
// Creates a new block in a given page at a given position.
// All blocks at >= position are shifted down by 1 to make room.
// ─────────────────────────────────────────────
router.post(
  "/",
  [
    body("pageId").isUUID(),
    body("type").isIn(VALID_TYPES).withMessage(`type must be one of: ${VALID_TYPES.join(", ")}`),
    body("content").optional().isString().isLength({ max: 100000 }),
    body("position").isInt({ min: 0 }).withMessage("position must be a non-negative integer"),
    body("checked").optional().isBoolean(),
    body("tableData").optional().isArray(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    const { pageId, type, content = "", position, checked = false, tableData = null } = req.body;

    try {
      const page = await ownedPage(req, res, pageId);
      if (!page) return;

      // Shift existing blocks at this position downward to make room
      await req.db.query(
        "UPDATE blocks SET position = position + 1 WHERE page_id = $1 AND position >= $2",
        [pageId, position]
      );

      const { rows } = await req.db.query(
        `INSERT INTO blocks (page_id, type, content, position, checked, table_data)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, type, content, position, checked, table_data, created_at`,
        [pageId, type, content, position, checked, tableData ? JSON.stringify(tableData) : null]
      );

      res.status(201).json({ block: rows[0] });
    } catch (err) {
      console.error("Create block error:", err);
      res.status(500).json({ error: "Could not create block" });
    }
  }
);

// ─────────────────────────────────────────────
// PATCH /api/blocks/:id
// Updates one or more fields of a block.
// This is called on every auto-save keystroke, so it's kept lightweight.
// ─────────────────────────────────────────────
router.patch(
  "/:id",
  [
    param("id").isUUID(),
    body("type").optional().isIn(VALID_TYPES),
    body("content").optional().isString().isLength({ max: 100000 }),
    body("checked").optional().isBoolean(),
    body("tableData").optional().isArray(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    try {
      const block = await ownedBlock(req, res, req.params.id);
      if (!block) return;

      // Build the SET clause only for provided fields
      const fields = {};
      if (req.body.type      !== undefined) fields.type       = req.body.type;
      if (req.body.content   !== undefined) fields.content    = req.body.content;
      if (req.body.checked   !== undefined) fields.checked    = req.body.checked;
      if (req.body.tableData !== undefined) fields.table_data = JSON.stringify(req.body.tableData);

      if (Object.keys(fields).length === 0) {
        return res.status(422).json({ error: "No valid fields to update" });
      }

      const keys   = Object.keys(fields);
      const values = Object.values(fields);
      const setStr = keys.map((k, i) => `${k} = $${i + 1}`).join(", ");

      const { rows } = await req.db.query(
        `UPDATE blocks SET ${setStr}, updated_at = NOW()
         WHERE id = $${keys.length + 1}
         RETURNING id, type, content, position, checked, table_data, updated_at`,
        [...values, block.id]
      );

      res.json({ block: rows[0] });
    } catch (err) {
      console.error("Update block error:", err);
      res.status(500).json({ error: "Could not update block" });
    }
  }
);

// ─────────────────────────────────────────────
// DELETE /api/blocks/:id
// ─────────────────────────────────────────────
router.delete("/:id", param("id").isUUID(), async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

  try {
    const block = await ownedBlock(req, res, req.params.id);
    if (!block) return;

    // Delete the block
    await req.db.query("DELETE FROM blocks WHERE id = $1", [block.id]);

    // Close the gap in position — shift everything above this position down by 1
    await req.db.query(
      "UPDATE blocks SET position = position - 1 WHERE page_id = $1 AND position > $2",
      [block.page_id, block.position]
    );

    res.json({ message: "Block deleted" });
  } catch (err) {
    console.error("Delete block error:", err);
    res.status(500).json({ error: "Could not delete block" });
  }
});

// ─────────────────────────────────────────────
// PATCH /api/blocks/reorder
// Receives an ordered array of block IDs and updates their positions.
// Used for drag-and-drop reordering.
//
// Body: { pageId: "uuid", orderedIds: ["id1", "id2", ...] }
// ─────────────────────────────────────────────
router.patch(
  "/reorder",
  [
    body("pageId").isUUID(),
    body("orderedIds").isArray({ min: 1 }),
    body("orderedIds.*").isUUID(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    const { pageId, orderedIds } = req.body;
    const client = await req.db.connect(); // Use a transaction for atomicity

    try {
      const page = await ownedPage(req, res, pageId);
      if (!page) return;

      await client.query("BEGIN");

      // Update each block's position in a single unnest-based query —
      // much faster than N individual UPDATE statements for large lists.
      await client.query(
        `UPDATE blocks SET position = v.pos
         FROM (
           SELECT unnest($1::uuid[]) AS id, generate_series(0, $2) AS pos
         ) AS v
         WHERE blocks.id = v.id AND blocks.page_id = $3`,
        [orderedIds, orderedIds.length - 1, pageId]
      );

      await client.query("COMMIT");
      res.json({ message: "Blocks reordered" });
    } catch (err) {
      await client.query("ROLLBACK");
      console.error("Reorder error:", err);
      res.status(500).json({ error: "Could not reorder blocks" });
    } finally {
      client.release();
    }
  }
);

module.exports = router;
