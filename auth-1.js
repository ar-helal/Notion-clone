// ─────────────────────────────────────────────────────────────
// middleware/auth.js  —  JWT Authentication Middleware
//
// Usage: router.get("/protected", authenticate, handler)
//
// After `authenticate` runs, req.userId is set to the authenticated
// user's UUID so downstream route handlers don't need to re-verify.
// ─────────────────────────────────────────────────────────────
const jwt = require("jsonwebtoken");

/**
 * authenticate — Express middleware
 *
 * Expects:   Authorization: Bearer <token>
 * Sets:      req.userId (string UUID)
 * Rejects:   401 if token is missing, malformed, or expired
 */
function authenticate(req, res, next) {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "Authentication token required" });
  }

  try {
    // jwt.verify throws if the token is invalid or expired
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    // `sub` (subject) is the convention for storing the user's primary key in a JWT.
    // We set this when signing tokens in routes/auth.js → signToken(userId).
    req.userId = payload.sub;
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Token has expired, please log in again" });
    }
    return res.status(401).json({ error: "Invalid authentication token" });
  }
}

/**
 * optionalAuthenticate — like authenticate, but allows unauthenticated requests.
 * If a valid token is present, sets req.userId; otherwise continues without it.
 * Useful for endpoints that have both public and private behaviour.
 */
function optionalAuthenticate(req, _res, next) {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (token) {
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.userId = payload.sub;
    } catch {
      // Token invalid but we continue anyway (optional auth)
    }
  }
  next();
}

module.exports = { authenticate, optionalAuthenticate };
