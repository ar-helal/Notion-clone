// ─────────────────────────────────────────────────────────────
// routes/auth.js  —  Authentication Routes
//
// POST /api/auth/signup   Create a new user account
// POST /api/auth/login    Authenticate and receive JWT
// GET  /api/auth/me       Get the currently logged-in user
// POST /api/auth/logout   Invalidate token (client-side only for JWT)
// ─────────────────────────────────────────────────────────────
const router  = require("express").Router();
const bcrypt  = require("bcryptjs");
const jwt     = require("jsonwebtoken");
const { body, validationResult } = require("express-validator");

const { authenticate } = require("../middleware/auth");

// ── Helper: sign a JWT ──────────────────────────────────────
const signToken = (userId) =>
  jwt.sign(
    { sub: userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );

// ── Helper: validation error response ──────────────────────
const checkValidation = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(422).json({ errors: errors.array() });
    return true; // signals caller to stop
  }
  return false;
};

// ─────────────────────────────────────────────
// POST /api/auth/signup
// ─────────────────────────────────────────────
router.post(
  "/signup",
  [
    body("name").trim().notEmpty().withMessage("Name is required"),
    body("email").isEmail().normalizeEmail().withMessage("Valid email required"),
    body("password").isLength({ min: 8 }).withMessage("Password must be at least 8 characters"),
  ],
  async (req, res) => {
    if (checkValidation(req, res)) return;

    const { name, email, password } = req.body;

    try {
      // 1. Check if email already exists
      const existing = await req.db.query(
        "SELECT id FROM users WHERE email = $1",
        [email]
      );
      if (existing.rows.length > 0) {
        return res.status(409).json({ error: "Email is already registered" });
      }

      // 2. Hash the password (12 salt rounds is the current security standard)
      const passwordHash = await bcrypt.hash(password, 12);

      // 3. Insert user — the DB trigger auto-creates a default workspace
      const { rows } = await req.db.query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, name, email, created_at`,
        [name, email, passwordHash]
      );
      const user = rows[0];

      // 4. Issue JWT
      const token = signToken(user.id);

      res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email } });
    } catch (err) {
      console.error("Signup error:", err);
      res.status(500).json({ error: "Could not create account" });
    }
  }
);

// ─────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────
router.post(
  "/login",
  [
    body("email").isEmail().normalizeEmail(),
    body("password").notEmpty(),
  ],
  async (req, res) => {
    if (checkValidation(req, res)) return;

    const { email, password } = req.body;

    try {
      // 1. Look up user (select password hash only when needed — never return it)
      const { rows } = await req.db.query(
        "SELECT id, name, email, password_hash FROM users WHERE email = $1",
        [email]
      );

      // Use a consistent-time response to prevent user enumeration attacks
      const user = rows[0];
      const dummyHash = "$2a$12$000000000000000000000000000000000000000000000000000000"; // constant-time
      const match = await bcrypt.compare(password, user ? user.password_hash : dummyHash);

      if (!user || !match) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      const token = signToken(user.id);
      res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ error: "Authentication failed" });
    }
  }
);

// ─────────────────────────────────────────────
// GET /api/auth/me  (requires valid JWT)
// ─────────────────────────────────────────────
router.get("/me", authenticate, async (req, res) => {
  try {
    const { rows } = await req.db.query(
      "SELECT id, name, email, created_at FROM users WHERE id = $1",
      [req.userId]
    );
    if (!rows[0]) return res.status(404).json({ error: "User not found" });
    res.json({ user: rows[0] });
  } catch (err) {
    res.status(500).json({ error: "Could not fetch user" });
  }
});

// ─────────────────────────────────────────────
// POST /api/auth/logout
// With stateless JWT, logout is handled client-side (discard the token).
// If you later add a token blocklist or refresh tokens, revoke them here.
// ─────────────────────────────────────────────
router.post("/logout", authenticate, (_req, res) => {
  res.json({ message: "Logged out successfully" });
});

module.exports = router;
