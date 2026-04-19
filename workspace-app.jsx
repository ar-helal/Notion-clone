import { useState, useRef, useEffect, useCallback } from "react";

// ─────────────────────────────────────────────
// GLOBAL STYLES (injected once into <head>)
// ─────────────────────────────────────────────
const GLOBAL_STYLE = `
  @import url('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,600;1,400&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; overflow: hidden; }
  body { font-family: 'DM Sans', sans-serif; background: #FAFAF8; color: #1C1917; -webkit-font-smoothing: antialiased; }

  /* Scrollbars */
  ::-webkit-scrollbar { width: 5px; height: 5px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: #D6D3CD; border-radius: 10px; }

  /* ContentEditable placeholders */
  [contenteditable][data-placeholder]:empty::before {
    content: attr(data-placeholder);
    color: #C4BFB9;
    pointer-events: none;
    font-weight: 400;
  }
  [contenteditable]:focus { outline: none; }

  /* Block hover actions */
  .ws-block-wrap { position: relative; }
  .ws-block-handle { opacity: 0; transition: opacity 0.12s; position: absolute; left: -52px; top: 3px; display: flex; gap: 2px; }
  .ws-block-wrap:hover .ws-block-handle { opacity: 1; }

  /* Sidebar item hover */
  .ws-nav-item { transition: background 0.1s ease; border-radius: 7px; cursor: pointer; }
  .ws-nav-item:hover { background: rgba(0,0,0,0.055); }
  .ws-nav-item.ws-active { background: rgba(231,111,81,0.1); }

  /* Handle buttons */
  .ws-icon-btn {
    display: flex; align-items: center; justify-content: center;
    border: none; background: transparent; cursor: pointer;
    border-radius: 5px; color: #A8A29E; transition: background 0.1s, color 0.1s;
    font-family: 'DM Sans', sans-serif;
  }
  .ws-icon-btn:hover { background: rgba(0,0,0,0.07); color: #57534E; }

  /* Slash command menu */
  .ws-slash-menu {
    position: fixed; z-index: 999;
    background: #FFFFFF; border: 1px solid #E8E4DE;
    border-radius: 11px; padding: 6px;
    box-shadow: 0 12px 40px rgba(0,0,0,0.13), 0 2px 8px rgba(0,0,0,0.06);
    min-width: 230px; max-height: 320px; overflow-y: auto;
    animation: ws-pop 0.12s ease-out;
  }
  .ws-slash-item { display: flex; align-items: center; gap: 10px; padding: 7px 8px; border-radius: 7px; cursor: pointer; transition: background 0.08s; }
  .ws-slash-item:hover, .ws-slash-item.ws-selected { background: #F5F3EF; }
  .ws-slash-icon { width: 30px; height: 30px; background: #F0EDE8; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; color: #57534E; flex-shrink: 0; }

  /* Formatting toolbar */
  .ws-fmt-bar {
    position: fixed; z-index: 1000;
    background: #1E1B18; border-radius: 9px;
    padding: 4px 5px; display: flex; align-items: center; gap: 1px;
    box-shadow: 0 6px 24px rgba(0,0,0,0.28);
    transform: translateX(-50%) translateY(-100%);
    animation: ws-pop 0.1s ease-out;
  }
  .ws-fmt-btn {
    border: none; background: transparent; color: #D6D3CD;
    width: 29px; height: 27px; border-radius: 6px; cursor: pointer;
    font-size: 13px; font-weight: 600;
    display: flex; align-items: center; justify-content: center;
    transition: background 0.1s, color 0.1s;
    font-family: 'DM Sans', sans-serif;
  }
  .ws-fmt-btn:hover { background: rgba(255,255,255,0.14); color: white; }
  .ws-fmt-sep { width: 1px; height: 16px; background: #3D3A36; margin: 0 3px; }

  /* Table */
  .ws-table { border-collapse: collapse; width: 100%; font-size: 14px; }
  .ws-table td { border: 1px solid #E8E4DE; padding: 7px 11px; vertical-align: top; min-width: 80px; }
  .ws-table tr:first-child td { background: #F5F3EF; font-weight: 600; font-size: 13px; color: #57534E; }
  .ws-table td [contenteditable] { min-width: 50px; outline: none; }

  /* Auth card */
  .ws-auth-input {
    width: 100%; padding: 10px 13px;
    border: 1.5px solid #E8E4DE; border-radius: 8px;
    font-size: 14px; font-family: 'DM Sans', sans-serif;
    outline: none; transition: border-color 0.15s, box-shadow 0.15s;
    background: white; color: #1C1917;
  }
  .ws-auth-input:focus { border-color: #E76F51; box-shadow: 0 0 0 3px rgba(231,111,81,0.12); }

  /* Animations */
  @keyframes ws-pop {
    from { opacity: 0; transform: translateX(-50%) translateY(calc(-100% + 6px)) scale(0.97); }
    to   { opacity: 1; transform: translateX(-50%) translateY(-100%) scale(1); }
  }
  @keyframes ws-fade-in { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
  .ws-fade-in { animation: ws-fade-in 0.2s ease-out; }

  /* Page title */
  .ws-page-title {
    font-family: 'Lora', serif; font-size: 40px; font-weight: 600;
    line-height: 1.25; color: #1C1917; word-break: break-word;
  }
  .ws-page-title:empty::before { font-family: 'DM Sans', sans-serif; font-weight: 300; }

  /* Checklist */
  .ws-checkbox { width: 16px; height: 16px; accent-color: #E76F51; cursor: pointer; flex-shrink: 0; margin-top: 4px; }
`;

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
const uid = () => Math.random().toString(36).slice(2, 9);

const BLOCK_MENU = [
  { type: "text",     icon: "¶",   label: "Text",           desc: "Plain paragraph" },
  { type: "h1",       icon: "H1",  label: "Heading 1",      desc: "Big section title" },
  { type: "h2",       icon: "H2",  label: "Heading 2",      desc: "Medium section title" },
  { type: "h3",       icon: "H3",  label: "Heading 3",      desc: "Small section title" },
  { type: "bullet",   icon: "•",   label: "Bulleted list",  desc: "Unordered list items" },
  { type: "numbered", icon: "1.",  label: "Numbered list",  desc: "Ordered list items" },
  { type: "todo",     icon: "☐",   label: "To-do",          desc: "Checkboxes for tasks" },
  { type: "divider",  icon: "—",   label: "Divider",        desc: "Horizontal separator" },
  { type: "table",    icon: "⊞",   label: "Table",          desc: "Rows and columns" },
  { type: "image",    icon: "🖼",   label: "Image",          desc: "Upload or embed image" },
];

const BLOCK_PLACEHOLDER = {
  text: "Type '/' for commands…",
  h1: "Heading 1", h2: "Heading 2", h3: "Heading 3",
  bullet: "List item", numbered: "List item", todo: "To-do item",
};

// ─────────────────────────────────────────────
// SEED DATA
// ─────────────────────────────────────────────
const makeSeedPages = () => ({
  p1: { id: "p1", title: "Getting Started", emoji: "👋", parentId: null },
  p2: { id: "p2", title: "My Projects",     emoji: "📁", parentId: null },
  p3: { id: "p3", title: "Project Alpha",   emoji: "🚀", parentId: "p2" },
  p4: { id: "p4", title: "Design System",   emoji: "🎨", parentId: "p2" },
  p5: { id: "p5", title: "Meeting Notes",   emoji: "📝", parentId: null },
});

const makeSeedBlocks = () => ({
  p1: [
    { id: uid(), type: "h1",       content: "Welcome to WorkSpace ✨" },
    { id: uid(), type: "text",     content: "This is your personal workspace. Organize notes, projects, and ideas — all in one beautiful place. Select any text to apply <strong>bold</strong>, <em>italic</em>, or <u>underline</u> formatting." },
    { id: uid(), type: "h2",       content: "Getting Started" },
    { id: uid(), type: "bullet",   content: "Press <kbd style='background:#F0EDE8;border:1px solid #D6D3CD;border-radius:3px;padding:1px 5px;font-size:12px'>/</kbd> in any block to open the command menu" },
    { id: uid(), type: "bullet",   content: "Click <strong>+</strong> beside a block to insert below it" },
    { id: uid(), type: "bullet",   content: "Create nested pages using the sidebar <strong>+</strong> or the button below" },
    { id: uid(), type: "h2",       content: "Your Checklist" },
    { id: uid(), type: "todo",     content: "Explore the editor",        checked: true },
    { id: uid(), type: "todo",     content: "Create my first page",      checked: false },
    { id: uid(), type: "todo",     content: "Try inserting a table",     checked: false },
    { id: uid(), type: "todo",     content: "Upload an image",           checked: false },
  ],
  p2: [
    { id: uid(), type: "h1",   content: "My Projects 📁" },
    { id: uid(), type: "text", content: "Track all your projects here. Expand the sidebar to see sub-pages like Project Alpha and Design System." },
  ],
  p3: [
    { id: uid(), type: "h1",       content: "Project Alpha 🚀" },
    { id: uid(), type: "text",     content: "An ambitious initiative. Use this page to track milestones, team members, and progress." },
    { id: uid(), type: "h2",       content: "Milestones" },
    { id: uid(), type: "numbered", content: "Requirements &amp; discovery" },
    { id: uid(), type: "numbered", content: "Architecture design" },
    { id: uid(), type: "numbered", content: "Build MVP" },
    { id: uid(), type: "numbered", content: "Launch 🎉" },
    { id: uid(), type: "h2",       content: "Team" },
    { id: uid(), type: "table",    content: "", rows: [["Name","Role","Status"],["Alice","Lead Dev","🟢 Active"],["Bob","Designer","🟢 Active"],["Carol","PM","🟡 Busy"]] },
  ],
  p4: [
    { id: uid(), type: "h1",     content: "Design System 🎨" },
    { id: uid(), type: "text",   content: "Our component library and visual language guide." },
    { id: uid(), type: "h2",     content: "Color Palette" },
    { id: uid(), type: "bullet", content: "Primary: <strong>Coral #E76F51</strong>" },
    { id: uid(), type: "bullet", content: "Background: <strong>Warm White #FAFAF8</strong>" },
    { id: uid(), type: "bullet", content: "Text: <strong>Charcoal #1C1917</strong>" },
    { id: uid(), type: "bullet", content: "Sidebar: <strong>Stone #F5F4F0</strong>" },
    { id: uid(), type: "h2",     content: "Typography" },
    { id: uid(), type: "table",  content: "", rows: [["Usage","Font","Weight"],["Page titles","Lora (serif)","600"],["UI / Body","DM Sans","300–600"],["Code","Monospace","400"]] },
  ],
  p5: [
    { id: uid(), type: "h1",       content: "Meeting Notes 📝" },
    { id: uid(), type: "text",     content: "Weekly team sync — every Monday at 10 AM." },
    { id: uid(), type: "h2",       content: "Agenda" },
    { id: uid(), type: "table",    content: "", rows: [["Topic","Owner","Duration"],["Sprint review","Alice","20 min"],["Blockers","All","10 min"],["Planning","Bob","30 min"]] },
    { id: uid(), type: "h2",       content: "Action Items" },
    { id: uid(), type: "todo",     content: "Update roadmap",           checked: false },
    { id: uid(), type: "todo",     content: "Send recap email",         checked: true },
    { id: uid(), type: "todo",     content: "Schedule design review",   checked: false },
  ],
});

// ─────────────────────────────────────────────
// ROOT APP
// ─────────────────────────────────────────────
export default function App() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const el = document.createElement("style");
    el.textContent = GLOBAL_STYLE;
    document.head.appendChild(el);
    return () => document.head.removeChild(el);
  }, []);

  if (!user) return <AuthScreen onAuth={setUser} />;
  return <WorkspaceScreen user={user} onLogout={() => setUser(null)} />;
}

// ─────────────────────────────────────────────
// AUTH SCREEN
// ─────────────────────────────────────────────
function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    if (!form.email || !form.password) { setError("Please fill all fields."); return; }
    if (mode === "signup" && !form.name) { setError("Name is required."); return; }
    setLoading(true);
    // Simulate API call
    setTimeout(() => {
      onAuth({ id: uid(), name: form.name || form.email.split("@")[0], email: form.email });
    }, 500);
  };

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(145deg,#FAFAF8 0%,#F0EDE8 60%,#EAE3D8 100%)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 400, background: "white", borderRadius: 18, padding: "44px 40px", boxShadow: "0 24px 72px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04)", border: "1px solid #EAE6E0" }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <div style={{ width: 50, height: 50, background: "linear-gradient(135deg,#E76F51,#D4604A)", borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px", fontSize: 22, boxShadow: "0 6px 20px rgba(231,111,81,0.3)" }}>✦</div>
          <h1 style={{ fontFamily: "Lora, serif", fontSize: 26, fontWeight: 600, color: "#1C1917", letterSpacing: "-0.3px" }}>WorkSpace</h1>
          <p style={{ color: "#A8A29E", fontSize: 14, marginTop: 4 }}>{mode === "login" ? "Welcome back" : "Create your account"}</p>
        </div>

        <form onSubmit={submit}>
          {mode === "signup" && (
            <Field label="Full Name">
              <input className="ws-auth-input" type="text" placeholder="Alice Johnson" value={form.name} onChange={set("name")} />
            </Field>
          )}
          <Field label="Email">
            <input className="ws-auth-input" type="email" placeholder="alice@example.com" value={form.email} onChange={set("email")} />
          </Field>
          <Field label="Password">
            <input className="ws-auth-input" type="password" placeholder="••••••••" value={form.password} onChange={set("password")} />
          </Field>

          {error && <p style={{ color: "#E76F51", fontSize: 13, marginBottom: 14 }}>{error}</p>}

          <button type="submit" disabled={loading}
            style={{ width: "100%", padding: "11px", background: loading ? "#EAA090" : "#E76F51", color: "white", border: "none", borderRadius: 9, fontSize: 14, fontWeight: 600, cursor: loading ? "default" : "pointer", fontFamily: "DM Sans, sans-serif", marginTop: 4, transition: "background 0.15s", letterSpacing: "0.01em" }}>
            {loading ? "Signing in…" : mode === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>

        <p style={{ textAlign: "center", marginTop: 20, fontSize: 13, color: "#A8A29E" }}>
          {mode === "login" ? "No account? " : "Already have one? "}
          <button onClick={() => { setMode(m => m === "login" ? "signup" : "login"); setError(""); }}
            style={{ color: "#E76F51", background: "none", border: "none", cursor: "pointer", fontWeight: 500, fontFamily: "DM Sans, sans-serif", fontSize: 13 }}>
            {mode === "login" ? "Sign up free" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#57534E", marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────
// WORKSPACE SCREEN
// ─────────────────────────────────────────────
function WorkspaceScreen({ user, onLogout }) {
  const [pages,         setPages]         = useState(() => makeSeedPages());
  const [blocks,        setBlocks]        = useState(() => makeSeedBlocks());
  const [currentPageId, setCurrentPageId] = useState("p1");
  const [sidebarOpen,   setSidebarOpen]   = useState(true);
  const [expanded,      setExpanded]      = useState({ p2: true });

  const getChildren = useCallback((pid) =>
    Object.values(pages).filter(p => p.parentId === pid), [pages]);

  const createPage = useCallback((parentId = null) => {
    const id = uid();
    const emojis = ["📄","📋","🗒️","📓","📔","🗂️"];
    setPages(prev => ({ ...prev, [id]: { id, title: "Untitled", emoji: emojis[Math.floor(Math.random() * emojis.length)], parentId } }));
    setBlocks(prev => ({ ...prev, [id]: [{ id: uid(), type: "h1", content: "", checked: false }] }));
    if (parentId) setExpanded(prev => ({ ...prev, [parentId]: true }));
    setCurrentPageId(id);
    return id;
  }, []);

  const deletePage = useCallback((pageId) => {
    setPages(prev => {
      const next = { ...prev };
      const kill = [pageId];
      const desc = (pid) => Object.values(next).forEach(p => { if (p.parentId === pid) { kill.push(p.id); desc(p.id); } });
      desc(pageId);
      kill.forEach(id => delete next[id]);
      return next;
    });
    setBlocks(prev => { const n = { ...prev }; delete n[pageId]; return n; });
    if (currentPageId === pageId) setCurrentPageId("p1");
  }, [currentPageId]);

  const updatePageMeta = useCallback((id, updates) =>
    setPages(prev => ({ ...prev, [id]: { ...prev[id], ...updates } })), []);

  const updateBlocks = useCallback((pageId, newBlocks) =>
    setBlocks(prev => ({ ...prev, [pageId]: newBlocks })), []);

  const currentPage   = pages[currentPageId];
  const currentBlocks = blocks[currentPageId] || [];

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden", background: "#FAFAF8" }}>
      {sidebarOpen && (
        <Sidebar
          user={user}
          pages={pages}
          currentPageId={currentPageId}
          expanded={expanded}
          setExpanded={setExpanded}
          onSelect={setCurrentPageId}
          onCreate={createPage}
          onDelete={deletePage}
          onLogout={onLogout}
          getChildren={getChildren}
        />
      )}

      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* Top bar */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 20px", height: 46, borderBottom: "1px solid #EAE6E0", background: "rgba(255,255,255,0.8)", backdropFilter: "blur(8px)", flexShrink: 0 }}>
          <button className="ws-icon-btn" style={{ width: 30, height: 30, fontSize: 17 }} onClick={() => setSidebarOpen(s => !s)}>☰</button>
          <span style={{ fontSize: 13, color: "#A8A29E", flex: 1 }}>{currentPage?.emoji} {currentPage?.title || "Untitled"}</span>
          <button onClick={() => createPage(null)}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 7, border: "1px solid #E8E4DE", background: "transparent", cursor: "pointer", fontSize: 13, color: "#57534E", fontFamily: "DM Sans, sans-serif", transition: "background 0.1s" }}
            onMouseEnter={e => e.currentTarget.style.background = "#F5F3EF"}
            onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
            + New Page
          </button>
        </div>

        {currentPage && (
          <Editor
            key={currentPageId}
            page={currentPage}
            blocks={currentBlocks}
            allPages={pages}
            onUpdateBlocks={(nb) => updateBlocks(currentPageId, nb)}
            onUpdatePage={(u) => updatePageMeta(currentPageId, u)}
            onCreateSubpage={() => createPage(currentPageId)}
            onNavigate={setCurrentPageId}
          />
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// SIDEBAR
// ─────────────────────────────────────────────
function Sidebar({ user, pages, currentPageId, expanded, setExpanded, onSelect, onCreate, onDelete, onLogout, getChildren }) {
  const rootPages = Object.values(pages).filter(p => !p.parentId);

  return (
    <div style={{ width: 248, background: "#F5F4F0", borderRight: "1px solid #EAE6E0", display: "flex", flexDirection: "column", flexShrink: 0 }}>
      {/* User */}
      <div style={{ padding: "14px 12px 12px", borderBottom: "1px solid #EAE6E0", display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ width: 32, height: 32, background: "linear-gradient(135deg,#E76F51,#C85A3E)", borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontWeight: 600, fontSize: 14, flexShrink: 0, boxShadow: "0 2px 8px rgba(231,111,81,0.35)" }}>
          {user.name[0].toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#1C1917", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.name}</div>
          <div style={{ fontSize: 11, color: "#A8A29E", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.email}</div>
        </div>
      </div>

      {/* Quick actions */}
      <div style={{ padding: "8px 8px 4px" }}>
        <NavActionRow icon="🔍" label="Search" />
        <NavActionRow icon="📥" label="Inbox" />
        <NavActionRow icon="⚙️" label="Settings" />
      </div>

      <div style={{ padding: "8px 16px 4px", fontSize: 10.5, fontWeight: 600, color: "#B8B0A8", letterSpacing: "0.07em", textTransform: "uppercase" }}>Pages</div>

      {/* Page tree */}
      <div style={{ flex: 1, overflowY: "auto", padding: "0 8px 8px" }}>
        {rootPages.map(page => (
          <PageTreeItem
            key={page.id}
            page={page}
            depth={0}
            currentPageId={currentPageId}
            expanded={expanded}
            setExpanded={setExpanded}
            onSelect={onSelect}
            onCreate={onCreate}
            onDelete={onDelete}
            getChildren={getChildren}
          />
        ))}
        <button
          className="ws-nav-item ws-icon-btn"
          style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", fontSize: 13, color: "#B8B0A8", marginTop: 4, borderRadius: 7 }}
          onClick={() => onCreate(null)}>
          <span style={{ fontSize: 16, lineHeight: 1 }}>+</span> Add a page
        </button>
      </div>

      {/* Footer */}
      <div style={{ padding: "10px 8px", borderTop: "1px solid #EAE6E0" }}>
        <button className="ws-nav-item ws-icon-btn" style={{ width: "100%", display: "flex", gap: 8, padding: "8px 10px", fontSize: 13, color: "#78716C", borderRadius: 7 }} onClick={onLogout}>
          <span>🚪</span> Sign out
        </button>
      </div>
    </div>
  );
}

function NavActionRow({ icon, label }) {
  return (
    <button className="ws-nav-item ws-icon-btn" style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", fontSize: 13, color: "#57534E", borderRadius: 7, marginBottom: 1 }}>
      <span style={{ fontSize: 14 }}>{icon}</span>{label}
    </button>
  );
}

function PageTreeItem({ page, depth, currentPageId, expanded, setExpanded, onSelect, onCreate, onDelete, getChildren }) {
  const [hover, setHover] = useState(false);
  const children = getChildren(page.id);
  const isExpanded = expanded[page.id];
  const isActive   = page.id === currentPageId;

  return (
    <div>
      <div
        className={`ws-nav-item${isActive ? " ws-active" : ""}`}
        style={{ display: "flex", alignItems: "center", gap: 3, padding: `6px 8px 6px ${8 + depth * 14}px`, position: "relative" }}
        onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>

        <button
          className="ws-icon-btn"
          style={{ width: 18, height: 18, fontSize: 9, color: "#C4BFB9", flexShrink: 0 }}
          onClick={e => { e.stopPropagation(); setExpanded(p => ({ ...p, [page.id]: !p[page.id] })); }}>
          {children.length > 0 ? (isExpanded ? "▼" : "▶") : ""}
        </button>

        <span style={{ fontSize: 14, flexShrink: 0 }}>{page.emoji}</span>

        <span
          onClick={() => onSelect(page.id)}
          style={{ flex: 1, fontSize: 13, color: isActive ? "#E76F51" : "#1C1917", fontWeight: isActive ? 500 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", cursor: "pointer" }}>
          {page.title || "Untitled"}
        </span>

        {hover && (
          <div style={{ display: "flex", gap: 1, flexShrink: 0 }}>
            <button className="ws-icon-btn" style={{ width: 20, height: 20, fontSize: 13 }} onClick={e => { e.stopPropagation(); onCreate(page.id); }} title="Add sub-page">+</button>
            <button className="ws-icon-btn" style={{ width: 20, height: 20, fontSize: 11 }} onClick={e => { e.stopPropagation(); onDelete(page.id); }} title="Delete">✕</button>
          </div>
        )}
      </div>

      {isExpanded && children.map(child => (
        <PageTreeItem key={child.id} page={child} depth={depth + 1}
          currentPageId={currentPageId} expanded={expanded} setExpanded={setExpanded}
          onSelect={onSelect} onCreate={onCreate} onDelete={onDelete} getChildren={getChildren} />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────
// EDITOR
// ─────────────────────────────────────────────
function Editor({ page, blocks, allPages, onUpdateBlocks, onUpdatePage, onCreateSubpage, onNavigate }) {
  const [slashMenu,   setSlashMenu]   = useState(null); // { blockId, x, y, query }
  const [fmtBar,      setFmtBar]      = useState(null); // { x, y }
  const [focusedId,   setFocusedId]   = useState(null);
  const containerRef = useRef(null);

  // ── Selection → formatting toolbar ──────────
  useEffect(() => {
    const onSel = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) { setFmtBar(null); return; }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      setFmtBar({ x: r.left + r.width / 2, y: r.top - 6 });
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  // ── Numbered list indexing ───────────────────
  const numberedCounter = {};
  blocks.forEach((b, i) => {
    if (b.type === "numbered") {
      const prev = blocks[i - 1];
      numberedCounter[b.id] = prev?.type === "numbered" ? (numberedCounter[prev.id] || 0) + 1 : 1;
    }
  });

  // ── Block mutations ──────────────────────────
  const addBlock = useCallback((afterId, type = "text") => {
    const nb = { id: uid(), type, content: "", checked: false };
    const idx = blocks.findIndex(b => b.id === afterId);
    const next = [...blocks];
    next.splice(idx === -1 ? next.length : idx + 1, 0, nb);
    onUpdateBlocks(next);
    setFocusedId(nb.id);
    return nb.id;
  }, [blocks, onUpdateBlocks]);

  const deleteBlock = useCallback((blockId) => {
    if (blocks.length <= 1) return;
    const idx = blocks.findIndex(b => b.id === blockId);
    onUpdateBlocks(blocks.filter(b => b.id !== blockId));
    const prev = blocks[Math.max(0, idx - 1)];
    if (prev) setFocusedId(prev.id);
  }, [blocks, onUpdateBlocks]);

  const updateBlock = useCallback((blockId, updates) =>
    onUpdateBlocks(blocks.map(b => b.id === blockId ? { ...b, ...updates } : b)), [blocks, onUpdateBlocks]);

  const changeType = useCallback((blockId, type) => {
    const extras = type === "table"
      ? { rows: [["Column 1","Column 2","Column 3"],["","",""]] }
      : {};
    updateBlock(blockId, { type, ...extras });
    setSlashMenu(null);
    setFocusedId(blockId);
  }, [updateBlock]);

  // ── Keyboard handler ─────────────────────────
  const handleKeyDown = useCallback((e, block) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const inherit = ["bullet","numbered","todo"].includes(block.type) ? block.type : "text";
      addBlock(block.id, inherit);
    }
    if (e.key === "Backspace") {
      const txt = e.currentTarget.innerText || "";
      if (txt === "" || txt === "\n") { e.preventDefault(); deleteBlock(block.id); }
    }
    if (e.key === "/") {
      const rect = e.currentTarget.getBoundingClientRect();
      setSlashMenu({ blockId: block.id, x: rect.left, y: rect.bottom + 4, query: "" });
    }
    if (e.key === "Escape") setSlashMenu(null);
  }, [addBlock, deleteBlock]);

  const handleInput = useCallback((e, blockId) => {
    const html = e.currentTarget.innerHTML;
    updateBlock(blockId, { content: html });
    // Update slash query
    const txt = e.currentTarget.innerText;
    const si = txt.lastIndexOf("/");
    if (si >= 0) setSlashMenu(prev => prev?.blockId === blockId ? { ...prev, query: txt.slice(si + 1).toLowerCase() } : null);
    else setSlashMenu(null);
  }, [updateBlock]);

  const applyFmt = (cmd, value) => { document.execCommand(cmd, false, value); };

  const applyCode = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const code = document.createElement("code");
    code.style.cssText = "background:#2D2A26;color:#E76F51;padding:1px 5px;border-radius:4px;font-size:0.87em;font-family:monospace";
    try { range.surroundContents(code); } catch {}
  };

  return (
    <div ref={containerRef} style={{ flex: 1, overflowY: "auto", position: "relative" }} onClick={() => setSlashMenu(null)}>
      <div style={{ maxWidth: 736, margin: "0 auto", padding: "56px 72px 200px" }}>

        {/* Page emoji + title */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 58, lineHeight: 1, marginBottom: 10, userSelect: "none", cursor: "default" }}>{page.emoji}</div>
          <div
            className="ws-page-title"
            contentEditable suppressContentEditableWarning
            data-placeholder="Untitled"
            style={{ minHeight: 52 }}
            dangerouslySetInnerHTML={{ __html: page.title }}
            onInput={e => onUpdatePage({ title: e.currentTarget.innerText.replace(/\n/g, "") })}
          />
        </div>

        {/* Blocks */}
        <div className="ws-fade-in">
          {blocks.map((block) => (
            <BlockItem
              key={block.id}
              block={block}
              isFocused={focusedId === block.id}
              numberedIndex={numberedCounter[block.id]}
              onFocus={() => setFocusedId(block.id)}
              onKeyDown={(e) => handleKeyDown(e, block)}
              onInput={(e) => handleInput(e, block.id)}
              onUpdate={(u) => updateBlock(block.id, u)}
              onDelete={() => deleteBlock(block.id)}
              onAddBelow={() => addBlock(block.id)}
            />
          ))}
        </div>

        {/* Add block footer */}
        <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 6 }}>
          <GhostBtn icon="+" label="Add a block" onClick={() => addBlock(blocks[blocks.length - 1]?.id, "text")} />
          <GhostBtn icon="📄" label="Add a sub-page" onClick={onCreateSubpage} />
        </div>
      </div>

      {/* Slash menu */}
      {slashMenu && (
        <SlashMenu
          x={slashMenu.x} y={slashMenu.y} query={slashMenu.query}
          onSelect={(type) => changeType(slashMenu.blockId, type)}
          onClose={() => setSlashMenu(null)}
        />
      )}

      {/* Formatting toolbar */}
      {fmtBar && (
        <div className="ws-fmt-bar" style={{ left: fmtBar.x, top: fmtBar.y }} onMouseDown={e => e.preventDefault()}>
          <button className="ws-fmt-btn" onClick={() => applyFmt("bold")}><strong>B</strong></button>
          <button className="ws-fmt-btn" onClick={() => applyFmt("italic")} style={{ fontStyle: "italic" }}>I</button>
          <button className="ws-fmt-btn" onClick={() => applyFmt("underline")} style={{ textDecoration: "underline" }}>U</button>
          <button className="ws-fmt-btn" onClick={() => applyFmt("strikeThrough")} style={{ textDecoration: "line-through" }}>S</button>
          <div className="ws-fmt-sep" />
          <button className="ws-fmt-btn" onClick={applyCode} style={{ fontFamily: "monospace", fontSize: 11 }}>{"</>"}</button>
          <button className="ws-fmt-btn" onClick={() => applyFmt("removeFormat")} style={{ fontSize: 11 }}>✕</button>
        </div>
      )}
    </div>
  );
}

function GhostBtn({ icon, label, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", border: "none", background: "transparent", cursor: "pointer", color: hov ? "#78716C" : "#C4BFB9", fontSize: 14, fontFamily: "DM Sans, sans-serif", transition: "color 0.15s" }}>
      <span style={{ width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 6, border: `1px solid ${hov ? "#D6D3CD" : "#E8E4DE"}`, fontSize: 13, transition: "border-color 0.15s" }}>{icon}</span>
      {label}
    </button>
  );
}

// ─────────────────────────────────────────────
// BLOCK ITEM
// ─────────────────────────────────────────────
function BlockItem({ block, isFocused, numberedIndex, onFocus, onKeyDown, onInput, onUpdate, onDelete, onAddBelow }) {
  const ref = useRef(null);
  const [hov, setHov] = useState(false);

  // Focus management — only focus when isFocused becomes true from a parent action
  useEffect(() => {
    if (isFocused && ref.current && document.activeElement !== ref.current) {
      ref.current.focus();
      try {
        const range = document.createRange();
        range.selectNodeContents(ref.current);
        range.collapse(false);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      } catch {}
    }
  }, [isFocused]);

  if (block.type === "divider") {
    return <hr style={{ border: "none", borderTop: "2px solid #EAE6E0", margin: "12px 0" }} />;
  }
  if (block.type === "table") return <TableBlock block={block} onUpdate={onUpdate} />;
  if (block.type === "image") return <ImageBlock block={block} onUpdate={onUpdate} />;

  const STYLES = {
    text:     { fontSize: 16, lineHeight: "1.75", color: "#1C1917" },
    h1:       { fontSize: 33, fontFamily: "Lora, serif", fontWeight: 600, lineHeight: "1.25", color: "#1C1917", marginTop: 28, marginBottom: 2 },
    h2:       { fontSize: 24, fontFamily: "Lora, serif", fontWeight: 600, lineHeight: "1.35", color: "#1C1917", marginTop: 22, marginBottom: 2 },
    h3:       { fontSize: 18, fontWeight: 600, lineHeight: "1.45", color: "#1C1917", marginTop: 16, marginBottom: 2 },
    bullet:   { fontSize: 16, lineHeight: "1.75", color: "#1C1917" },
    numbered: { fontSize: 16, lineHeight: "1.75", color: "#1C1917" },
    todo:     { fontSize: 16, lineHeight: "1.75", color: block.checked ? "#A8A29E" : "#1C1917", textDecoration: block.checked ? "line-through" : "none" },
  };

  const editable = (extraStyle = {}) => (
    <div
      ref={ref}
      contentEditable suppressContentEditableWarning
      data-placeholder={BLOCK_PLACEHOLDER[block.type] || ""}
      style={{ flex: 1, outline: "none", minHeight: "1.5em", wordBreak: "break-word", ...STYLES[block.type], ...extraStyle }}
      dangerouslySetInnerHTML={{ __html: block.content }}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      onInput={onInput}
    />
  );

  const wrapStyle = { position: "relative", margin: "1px 0" };

  return (
    <div className="ws-block-wrap" style={wrapStyle} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
      {/* Handle */}
      <div className="ws-block-handle" style={{ opacity: hov ? 1 : 0 }}>
        <button className="ws-icon-btn" style={{ width: 22, height: 22, fontSize: 15 }} onClick={onAddBelow} title="Add block below">+</button>
        <button className="ws-icon-btn" style={{ width: 22, height: 22, fontSize: 13, cursor: "grab" }} title="Drag">⠿</button>
      </div>

      {block.type === "todo" && (
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "2px 0" }}>
          <input type="checkbox" className="ws-checkbox" checked={!!block.checked} onChange={e => onUpdate({ checked: e.target.checked })} />
          {editable()}
        </div>
      )}
      {block.type === "bullet" && (
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "2px 0" }}>
          <span style={{ color: "#E76F51", fontSize: 20, lineHeight: "1.75", flexShrink: 0, marginTop: -2 }}>•</span>
          {editable()}
        </div>
      )}
      {block.type === "numbered" && (
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "2px 0" }}>
          <span style={{ color: "#E76F51", fontSize: 14, lineHeight: "1.75", fontWeight: 600, flexShrink: 0, width: 22, textAlign: "right" }}>{numberedIndex || 1}.</span>
          {editable()}
        </div>
      )}
      {["text","h1","h2","h3"].includes(block.type) && (
        <div style={{ padding: "2px 0" }}>{editable()}</div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// TABLE BLOCK
// ─────────────────────────────────────────────
function TableBlock({ block, onUpdate }) {
  const rows = block.rows || [["Col 1","Col 2"],["",""]];

  const setCell = (r, c, val) =>
    onUpdate({ rows: rows.map((row, ri) => ri === r ? row.map((cell, ci) => ci === c ? val : cell) : row) });
  const addRow = () => onUpdate({ rows: [...rows, new Array(rows[0]?.length || 2).fill("")] });
  const addCol = () => onUpdate({ rows: rows.map(row => [...row, ""]) });
  const delRow = (r) => rows.length > 1 && onUpdate({ rows: rows.filter((_, i) => i !== r) });
  const delCol = (c) => rows[0].length > 1 && onUpdate({ rows: rows.map(row => row.filter((_, i) => i !== c)) });

  return (
    <div style={{ margin: "12px 0", overflowX: "auto" }}>
      <table className="ws-table">
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c}>
                  <div contentEditable suppressContentEditableWarning
                    style={{ outline: "none", minWidth: 60, fontSize: 14, fontFamily: "DM Sans, sans-serif" }}
                    dangerouslySetInnerHTML={{ __html: cell }}
                    onInput={e => setCell(r, c, e.currentTarget.innerHTML)} />
                </td>
              ))}
              <td style={{ border: "none", padding: "2px 4px", verticalAlign: "middle" }}>
                <button className="ws-icon-btn" style={{ width: 18, height: 18, fontSize: 10 }} onClick={() => delRow(r)}>✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: "flex", gap: 6, marginTop: 7 }}>
        {[["+ Row", addRow],["+ Column", addCol]].map(([label, fn]) => (
          <button key={label} onClick={fn}
            style={{ padding: "4px 10px", fontSize: 12, border: "1px solid #E8E4DE", borderRadius: 6, background: "white", cursor: "pointer", color: "#78716C", fontFamily: "DM Sans, sans-serif", transition: "background 0.1s" }}
            onMouseEnter={e => e.currentTarget.style.background = "#F5F3EF"}
            onMouseLeave={e => e.currentTarget.style.background = "white"}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// IMAGE BLOCK
// ─────────────────────────────────────────────
function ImageBlock({ block, onUpdate }) {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);

  const load = (file) => {
    if (!file?.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = e => onUpdate({ content: e.target.result });
    reader.readAsDataURL(file);
  };

  if (block.content) {
    return (
      <div style={{ margin: "12px 0", position: "relative", display: "inline-block", maxWidth: "100%" }}>
        <img src={block.content} alt="Uploaded" style={{ maxWidth: "100%", borderRadius: 10, display: "block", boxShadow: "0 4px 20px rgba(0,0,0,0.1)" }} />
        <button onClick={() => onUpdate({ content: "" })}
          style={{ position: "absolute", top: 8, right: 8, background: "rgba(0,0,0,0.55)", color: "white", border: "none", borderRadius: 6, padding: "4px 9px", cursor: "pointer", fontSize: 12, fontFamily: "DM Sans, sans-serif" }}>
          Remove
        </button>
      </div>
    );
  }

  return (
    <div
      style={{ margin: "12px 0", border: `2px dashed ${drag ? "#E76F51" : "#D6D3CD"}`, borderRadius: 12, padding: "40px 24px", textAlign: "center", cursor: "pointer", background: drag ? "#FFF5F2" : "transparent", transition: "all 0.15s" }}
      onClick={() => inputRef.current?.click()}
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); load(e.dataTransfer.files[0]); }}>
      <div style={{ fontSize: 36, marginBottom: 8 }}>🖼️</div>
      <p style={{ color: "#A8A29E", fontSize: 14 }}>Click to upload or <strong>drag & drop</strong> an image</p>
      <p style={{ color: "#C4BFB9", fontSize: 12, marginTop: 4 }}>PNG, JPG, GIF, WebP supported</p>
      <input ref={inputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => load(e.target.files[0])} />
    </div>
  );
}

// ─────────────────────────────────────────────
// SLASH COMMAND MENU
// ─────────────────────────────────────────────
function SlashMenu({ x, y, query, onSelect, onClose }) {
  const [selIdx, setSelIdx] = useState(0);
  const items = BLOCK_MENU.filter(b =>
    !query || b.label.toLowerCase().includes(query) || b.desc.toLowerCase().includes(query));

  useEffect(() => setSelIdx(0), [query]);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); setSelIdx(i => (i + 1) % items.length); }
      if (e.key === "ArrowUp")   { e.preventDefault(); setSelIdx(i => (i - 1 + items.length) % items.length); }
      if (e.key === "Enter")     { e.preventDefault(); items[selIdx] && onSelect(items[selIdx].type); }
      if (e.key === "Escape")    onClose();
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [items, selIdx, onSelect, onClose]);

  if (!items.length) return null;

  // Clamp to viewport
  const menuW = 240, menuH = Math.min(items.length * 49 + 34, 320);
  const vw = window.innerWidth, vh = window.innerHeight;
  const left = Math.min(x, vw - menuW - 12);
  const top  = y + menuH > vh ? y - menuH - 4 : y;

  return (
    <div className="ws-slash-menu" style={{ left, top }} onClick={e => e.stopPropagation()}>
      <div style={{ padding: "4px 8px 6px", fontSize: 10.5, fontWeight: 600, color: "#B8B0A8", letterSpacing: "0.07em", textTransform: "uppercase" }}>Block Types</div>
      {items.map((item, i) => (
        <div key={item.type} className={`ws-slash-item${i === selIdx ? " ws-selected" : ""}`} onClick={() => onSelect(item.type)}>
          <div className="ws-slash-icon">{item.icon}</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 500, color: "#1C1917" }}>{item.label}</div>
            <div style={{ fontSize: 11, color: "#A8A29E", marginTop: 1 }}>{item.desc}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
