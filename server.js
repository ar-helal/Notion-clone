// ─────────────────────────────────────────────────────────────
// server.js  —  WorkSpace API Entry Point
// Stack: Node.js + Express + PostgreSQL + JWT
// ─────────────────────────────────────────────────────────────
require("dotenv").config();

const express    = require("express");
const cors       = require("cors");
const helmet     = require("helmet");
const morgan     = require("morgan");
const rateLimit  = require("express-rate-limit");
const { Pool }   = require("pg");

const authRoutes  = require("./routes/auth");
const pageRoutes  = require("./routes/pages");
const blockRoutes = require("./routes/blocks");

const app  = express();
const PORT = process.env.PORT || 4000;

// ─────────────────────────────────────────────
// DATABASE POOL  (shared across all routes)
// ─────────────────────────────────────────────
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Heroku / Railway style SSL; comment out for local dev
  // ssl: { rejectUnauthorized: false },
});

// Test connection on startup
pool.connect((err, client, release) => {
  if (err) { console.error("❌ Database connection failed:", err.message); process.exit(1); }
  console.log("✅ Connected to PostgreSQL");
  release();
});

// Attach pool to every request so routes can access it via req.db
app.use((req, _res, next) => { req.db = pool; next(); });

// ─────────────────────────────────────────────
// GLOBAL MIDDLEWARE
// ─────────────────────────────────────────────
app.use(helmet());                          // Security headers
app.use(cors({ origin: process.env.CLIENT_URL || "*", credentials: true }));
app.use(express.json({ limit: "10mb" }));   // Parse JSON (allow base64 images)
app.use(morgan("dev"));                     // Request logging

// Rate limiter — prevents brute-force on auth endpoints
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: "Too many requests" });

// ─────────────────────────────────────────────
// ROUTES
// ─────────────────────────────────────────────
app.use("/api/auth",   authLimiter, authRoutes);
app.use("/api/pages",  pageRoutes);
app.use("/api/blocks", blockRoutes);

// Health check
app.get("/api/health", (_req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));

// 404 fallback
app.use((_req, res) => res.status(404).json({ error: "Route not found" }));

// Global error handler
app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(err.status || 500).json({ error: err.message || "Internal server error" });
});

// ─────────────────────────────────────────────
// START
// ─────────────────────────────────────────────
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));

module.exports = app; // exported for testing
