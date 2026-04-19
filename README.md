# WorkSpace — Notion-like Web Application

A full-stack, block-based workspace application built with React, Node.js, Express, and PostgreSQL.

---

## Architecture Overview

The application follows a clean separation between frontend and backend. The **React frontend** is a fully client-side single-page application that communicates with the **Express REST API** using JWT authentication. The database layer uses **PostgreSQL** with a carefully designed schema that supports unlimited page nesting and efficient block ordering.

```
┌─────────────────────────────────┐       ┌──────────────────────────────┐
│        React Frontend           │ HTTP  │      Express API Server      │
│  (Vite + Tailwind + DM Sans)    │──────▶│  /api/auth  /api/pages       │
│                                 │       │  /api/blocks                 │
│  AuthScreen ──▶ WorkspaceScreen │       │                              │
│     Sidebar ──▶ Editor          │       │  JWT middleware on all        │
│     BlockItem (10 block types)  │◀──────│  protected routes            │
└─────────────────────────────────┘       └──────────────┬───────────────┘
                                                         │ pg Pool
                                          ┌──────────────▼───────────────┐
                                          │         PostgreSQL            │
                                          │  users → pages → blocks      │
                                          │  (self-referential nesting)  │
                                          └──────────────────────────────┘
```

### Key Design Decisions

**Why JWTs over sessions?** JWTs are stateless, meaning the server doesn't need to store session data. This makes the API horizontally scalable — you can run multiple API server instances without a shared session store. The tradeoff is that JWTs can't be invalidated before they expire, which is acceptable for an MVP.

**Why a flat blocks table instead of storing blocks inside the page?** Storing each block as its own row allows the auto-save system to send a tiny PATCH request containing only the changed block, rather than serialising and sending the entire page document on every keystroke. This is the same architecture Notion uses.

**Why a recursive CTE for deleting pages?** When you delete a page that has sub-pages, you want to delete the entire subtree. A recursive CTE does this in a single database round-trip, which is far more efficient than fetching all descendants and deleting them in a loop from the application layer.

---

## Project Structure

```
workspace/
├── backend/
│   ├── server.js              # Express entry point
│   ├── package.json
│   ├── .env                   # Create from .env.example
│   ├── middleware/
│   │   └── auth.js            # JWT verification middleware
│   ├── routes/
│   │   ├── auth.js            # /api/auth/signup, /login, /me
│   │   ├── pages.js           # /api/pages CRUD + nesting
│   │   └── blocks.js          # /api/blocks CRUD + reorder
│   ├── database/
│   │   └── schema.sql         # Full schema with triggers + seed data
│   └── src/api/
│       └── client.js          # Frontend API client + useAutoSave hook
│
└── frontend/
    ├── src/
    │   └── App.jsx            # Complete React application (workspace-app.jsx)
    ├── index.html
    ├── vite.config.js
    └── package.json
```

---

## Setup Instructions

### Prerequisites

You need Node.js 18+ and PostgreSQL 14+ installed. On macOS, install Postgres via `brew install postgresql@16`. On Ubuntu, use `apt install postgresql`.

### 1. Database Setup

```bash
# Create the database
createdb workspace_dev

# Run the schema (creates all tables, indexes, triggers, and seed data)
psql workspace_dev -f backend/database/schema.sql
```

### 2. Backend Setup

```bash
cd backend
npm install

# Create your environment file
cp .env.example .env
```

Then edit `.env` with your values:

```env
DATABASE_URL=postgresql://localhost:5432/workspace_dev
JWT_SECRET=your-very-long-random-secret-string-here
JWT_EXPIRES_IN=7d
PORT=4000
CLIENT_URL=http://localhost:5173
```

Generate a strong JWT secret with: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`

```bash
# Start the API server (with hot reload in development)
npm run dev
```

The API will be available at `http://localhost:4000`.

### 3. Frontend Setup

```bash
cd frontend
npm install

# Create environment file
echo "VITE_API_URL=http://localhost:4000/api" > .env.local

npm run dev
```

The app will open at `http://localhost:5173`.

---

## API Reference

### Authentication

All protected endpoints require the header `Authorization: Bearer <token>`. The token is returned on signup and login and should be stored in `localStorage`.

```
POST /api/auth/signup   { name, email, password }         → { token, user }
POST /api/auth/login    { email, password }                → { token, user }
GET  /api/auth/me                                          → { user }
POST /api/auth/logout                                      → { message }
```

### Pages

```
GET    /api/pages              List all pages (flat array, build tree on client)
POST   /api/pages              { title, emoji, parentId? }    → { page }
GET    /api/pages/:id          Returns { page, blocks } together (saves a round-trip)
PATCH  /api/pages/:id          { title?, emoji?, parentId? }  → { page }
DELETE /api/pages/:id          Deletes page + all descendants + all their blocks
```

### Blocks

```
GET    /api/blocks?pageId=:id                               → { blocks }
POST   /api/blocks             { pageId, type, content, position, checked?, tableData? }
PATCH  /api/blocks/:id         { type?, content?, checked?, tableData? }
DELETE /api/blocks/:id
PATCH  /api/blocks/reorder     { pageId, orderedIds: [] }   (for drag & drop)
```

---

## Block Types

Each block has a `type` field that determines how it renders. Here is the full list:

| Type | Description | Extra Fields |
|------|-------------|--------------|
| `text` | Plain paragraph with rich text | — |
| `h1`, `h2`, `h3` | Headings (Lora serif font) | — |
| `bullet` | Bulleted list item | — |
| `numbered` | Numbered list item | — |
| `todo` | Checkbox task item | `checked: boolean` |
| `divider` | Horizontal line | — |
| `image` | Image (base64 or URL) | `content: dataURI` |
| `table` | Editable data table | `table_data: string[][]` |

---

## Adding Real-Time Collaboration

The architecture is designed so you can add WebSocket collaboration later without restructuring. The recommended approach is:

1. Add `socket.io` to the Express server: `npm install socket.io`.
2. When a user edits a block, emit a `block:update` event to a room named after the page ID.
3. All other clients in the same room receive the event and update their local state.
4. Use operational transforms or CRDTs (like Yjs) if you need conflict resolution when two users edit the same block simultaneously.

---

## Production Deployment

For production, you'll want to add these steps to your CI/CD pipeline. Build the React app with `npm run build` inside the frontend directory. Serve the built `dist/` folder as static files from Express using `express.static`. Add SSL termination (via nginx or a cloud load balancer). Use a managed PostgreSQL service (Supabase, Neon, Railway, or AWS RDS). Set `NODE_ENV=production` and use a proper secret manager for `JWT_SECRET`.

---

## Roadmap (Post-MVP)

**Phase 2** — Drag-and-drop block reordering (use `@dnd-kit/core`), rich text with marks (links, inline code), and page cover images.

**Phase 3** — Real-time collaboration via WebSockets, presence indicators showing which users are viewing a page, and comment threads on blocks.

**Phase 4** — Advanced database views (Kanban board, calendar, gallery) built as specialized block types with their own data schemas.
