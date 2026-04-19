// ─────────────────────────────────────────────────────────────
// src/api/client.js  —  Frontend API Client
//
// A thin wrapper around fetch() that:
//   1. Automatically attaches the JWT from localStorage
//   2. Handles 401 (expired token) by redirecting to login
//   3. Parses JSON responses and surfaces errors consistently
//   4. Provides typed helper methods for every API endpoint
// ─────────────────────────────────────────────────────────────

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const TOKEN_KEY = "workspace_jwt";

// ── Token helpers ─────────────────────────────────────────────
export const getToken  = ()        => localStorage.getItem(TOKEN_KEY);
export const setToken  = (token)   => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = ()       => localStorage.removeItem(TOKEN_KEY);

// ── Core fetch wrapper ────────────────────────────────────────
async function request(method, path, body = null) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const config = { method, headers };
  if (body) config.body = JSON.stringify(body);

  const res = await fetch(`${BASE_URL}${path}`, config);

  // Token expired or invalid → clear local storage and reload to force re-login
  if (res.status === 401) {
    clearToken();
    window.location.href = "/";
    return;
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // Surface the server's error message in a predictable shape
    throw new Error(data.error || `Request failed: ${res.status}`);
  }

  return data;
}

// ── Shorthand methods ─────────────────────────────────────────
const get    = (path)         => request("GET",    path);
const post   = (path, body)   => request("POST",   path, body);
const patch  = (path, body)   => request("PATCH",  path, body);
const del    = (path)         => request("DELETE", path);

// ═══════════════════════════════════════════════════════════════
// AUTH
// ═══════════════════════════════════════════════════════════════
export const auth = {
  /**
   * Register a new user account.
   * On success, stores the returned JWT and returns the user object.
   */
  async signup(name, email, password) {
    const data = await post("/auth/signup", { name, email, password });
    setToken(data.token);
    return data.user;
  },

  /**
   * Authenticate an existing user.
   * On success, stores the returned JWT and returns the user object.
   */
  async login(email, password) {
    const data = await post("/auth/login", { email, password });
    setToken(data.token);
    return data.user;
  },

  /** Fetch the currently logged-in user's profile. */
  async me() {
    const data = await get("/auth/me");
    return data.user;
  },

  /** Log out — clears the local token. */
  async logout() {
    await post("/auth/logout").catch(() => {}); // Best effort; always clear locally
    clearToken();
  },
};

// ═══════════════════════════════════════════════════════════════
// PAGES
// ═══════════════════════════════════════════════════════════════
export const pages = {
  /** Fetch all pages for the current user (flat array; build tree on client). */
  list() {
    return get("/pages").then(d => d.pages);
  },

  /**
   * Get a single page plus all its blocks in one round-trip.
   * Returns { page, blocks }.
   */
  get(id) {
    return get(`/pages/${id}`);
  },

  /**
   * Create a new page. Pass parentId to nest it under an existing page.
   * Returns the newly created page object.
   */
  create({ title = "Untitled", emoji = "📄", parentId = null } = {}) {
    return post("/pages", { title, emoji, parentId }).then(d => d.page);
  },

  /**
   * Update page metadata (title, emoji, or parentId).
   * Only the fields you pass will be updated (PATCH semantics).
   */
  update(id, updates) {
    return patch(`/pages/${id}`, updates).then(d => d.page);
  },

  /** Delete a page and all of its descendants and their blocks. */
  delete(id) {
    return del(`/pages/${id}`);
  },
};

// ═══════════════════════════════════════════════════════════════
// BLOCKS
// ═══════════════════════════════════════════════════════════════
export const blocks = {
  /** Fetch all blocks for a page. */
  list(pageId) {
    return get(`/blocks?pageId=${pageId}`).then(d => d.blocks);
  },

  /**
   * Create a new block at the given position.
   * The server shifts existing blocks down to make room.
   */
  create({ pageId, type, content = "", position, checked = false, tableData = null }) {
    return post("/blocks", { pageId, type, content, position, checked, tableData })
      .then(d => d.block);
  },

  /**
   * Update a block's content, type, or checked state.
   * This is called by the auto-save debounce (see useAutoSave hook below).
   */
  update(id, updates) {
    return patch(`/blocks/${id}`, updates).then(d => d.block);
  },

  /** Delete a block. The server closes the position gap automatically. */
  delete(id) {
    return del(`/blocks/${id}`);
  },

  /**
   * Reorder all blocks in a page by providing the new ordered array of IDs.
   * Called after drag-and-drop completes.
   */
  reorder(pageId, orderedIds) {
    return patch("/blocks/reorder", { pageId, orderedIds });
  },
};

// ═══════════════════════════════════════════════════════════════
// AUTO-SAVE HOOK
// ═══════════════════════════════════════════════════════════════
/**
 * useAutoSave — a React hook that debounces block updates.
 *
 * Usage:
 *   const saveBlock = useAutoSave(800); // 800ms debounce
 *   saveBlock(blockId, { content: newHtml });
 *
 * Rather than saving on every keystroke (wasteful), we wait until the user
 * pauses for `delay` milliseconds and then send one PATCH request.
 * This is the same pattern Notion uses for their editor.
 */
import { useRef, useCallback } from "react";

export function useAutoSave(delay = 800) {
  const timers = useRef({}); // one timer per block ID

  const save = useCallback((blockId, updates) => {
    // Cancel any pending save for this block
    if (timers.current[blockId]) clearTimeout(timers.current[blockId]);

    // Schedule a new save after `delay` ms of inactivity
    timers.current[blockId] = setTimeout(async () => {
      try {
        await blocks.update(blockId, updates);
      } catch (err) {
        console.warn("Auto-save failed for block", blockId, err.message);
        // TODO: show a subtle "Save failed" indicator in the UI
      }
      delete timers.current[blockId];
    }, delay);
  }, [delay]);

  return save;
}

/**
 * buildPageTree — utility that converts the flat pages array from the API
 * into a nested tree structure that the sidebar can render recursively.
 *
 * The API returns a flat array (simpler, more flexible, single query).
 * The client builds the tree — this is intentional: the server doesn't
 * need to know how the UI wants to display the data.
 *
 * Example input:  [{ id: "a", parentId: null }, { id: "b", parentId: "a" }]
 * Example output: [{ id: "a", parentId: null, children: [{ id: "b", ... }] }]
 */
export function buildPageTree(flatPages) {
  const map   = {};
  const roots = [];

  // First pass: index all pages by ID
  flatPages.forEach(p => { map[p.id] = { ...p, children: [] }; });

  // Second pass: wire up parent-child relationships
  flatPages.forEach(p => {
    if (p.parent_id && map[p.parent_id]) {
      map[p.parent_id].children.push(map[p.id]);
    } else {
      roots.push(map[p.id]);
    }
  });

  return roots;
}
