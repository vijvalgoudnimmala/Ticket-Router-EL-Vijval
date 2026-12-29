import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Ticket,
  Users,
  Settings,
  ChartNoAxesCombined,
  Inbox,
  PlusCircle,
  Search,
  Bell,
  Menu,
  X,
  Headset,
  Sparkles,
  LogOut,
  MapPin,
} from "lucide-react";

import ManagerDashboard from "./pages/ManagerDashboard";
import AllTickets from "./pages/AllTickets";
import SubmitTicket from "./pages/SubmitTicket";
import TrackTicket from "./pages/TrackTicket";
import AdminUsers from "./pages/AdminUsers";
import AuthPage from "./pages/AuthPage";
import CommandPalette from "./components/CommandPalette";
import "./App.css";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://ticketrouter-api-vijval.onrender.com";

const navigation = {
  Manager: [
    { label: "Overview", icon: LayoutDashboard },
    { label: "All Tickets", icon: Ticket },
    { label: "Track Ticket", icon: MapPin },
    { label: "Users & Audit", icon: Users },
    { label: "Reports & Analytics", icon: ChartNoAxesCombined },
    { label: "Settings", icon: Settings },
  ],
  Agent: [
    { label: "My Tickets", icon: Inbox },
    { label: "All Tickets", icon: Ticket },
    { label: "Track Ticket", icon: MapPin },
  ],
  Customer: [
    { label: "My Tickets", icon: Ticket },
    { label: "Submit Ticket", icon: PlusCircle },
    { label: "Track Ticket", icon: MapPin },
  ],
};

function getAllowedWorkspaces(userRole) {
  if (userRole === "Admin") return ["Manager", "Agent", "Customer"];
  if (userRole === "Manager") return ["Manager", "Agent"];
  if (userRole === "Agent") return ["Agent"];
  return ["Customer"];
}

function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("tr_user") || "null");
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem("tr_token") || "");
  const isStaff = Boolean(user && ["Admin", "Manager", "Agent"].includes(user.role));
  const allowedWorkspaces = user ? getAllowedWorkspaces(user.role) : ["Customer"];

  const [role, setRole] = useState(allowedWorkspaces[0]);
  const [activePage, setActivePage] = useState(navigation[allowedWorkspaces[0]][0].label);
  const [trackRef, setTrackRef] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [quickTickets, setQuickTickets] = useState([]);

  useEffect(() => {
    if (!user) return;
    const allowed = getAllowedWorkspaces(user.role);
    setRole(allowed[0]);
    setActivePage(navigation[allowed[0]][0].label);
  }, [user]);

  // Global Cmd+K / Ctrl+K shortcut & Escape to close dialogs
  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setConfirmLogout(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Refresh quick ticket list whenever Command Palette opens
  useEffect(() => {
    if (!paletteOpen || !token) return;
    fetch(`${API_BASE}/api/tickets?limit=15`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.tickets) setQuickTickets(d.tickets);
      })
      .catch(() => {});
  }, [paletteOpen, token]);

  const handleAuth = (nextUser, nextToken) => {
    setUser(nextUser);
    setToken(nextToken);
  };

  const executeLogout = () => {
    localStorage.removeItem("tr_token");
    localStorage.removeItem("tr_user");
    setUser(null);
    setToken("");
    setTrackRef("");
    setPaletteOpen(false);
    setConfirmLogout(false);
  };

  const handleRoleChange = (event) => {
    const nextRole = event.target.value;
    if (!allowedWorkspaces.includes(nextRole)) return;
    setRole(nextRole);
    setActivePage(navigation[nextRole][0].label);
  };

  const openTracker = (ticketNumber) => {
    setTrackRef(ticketNumber);
    setActivePage("Track Ticket");
  };

  if (!user || !token) {
    return <AuthPage onAuth={handleAuth} />;
  }

  const initials = (user.name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-layout">
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        pages={navigation[role]}
        onNavigate={(label) => setActivePage(label)}
        onTrack={openTracker}
        tickets={quickTickets}
      />

      {/* Confirm Logout Dialog Panel */}
      {confirmLogout && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-dialog-title"
          onClick={() => setConfirmLogout(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(11, 18, 32, 0.45)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "400px",
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "16px",
              padding: "24px",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.18)",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div
                style={{
                  width: "40px",
                  height: "40px",
                  borderRadius: "12px",
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#dc2626",
                  flexShrink: 0,
                }}
              >
                <LogOut size={19} />
              </div>
              <div>
                <h3
                  id="logout-dialog-title"
                  style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0b1220" }}
                >
                  Log out of TicketRouter?
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#64748b" }}>
                  Signed in as {user.email || user.name}
                </p>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: "13.5px", color: "#334155", lineHeight: 1.5 }}>
              You will be returned to the sign-in screen. Your saved tickets and audit history will remain safe in the database.
            </p>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "6px" }}>
              <button
                type="button"
                onClick={() => setConfirmLogout(false)}
                style={{
                  padding: "9px 16px",
                  borderRadius: "9px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  color: "#334155",
                  fontSize: "13.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeLogout}
                style={{
                  padding: "9px 18px",
                  borderRadius: "9px",
                  border: "none",
                  background: "#dc2626",
                  color: "#fff",
                  fontSize: "13.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Yes, Log out
              </button>
            </div>
          </div>
        </div>
      )}

      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-icon">
            <Headset size={23} />
          </div>
          <div>
            <h2>TicketRouter</h2>
            <span>INTELLIGENT SUPPORT</span>
          </div>
          <button className="mobile-close" onClick={() => setSidebarOpen(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        {allowedWorkspaces.length > 1 ? (
          <div className="role-selector">
            <label htmlFor="role-select">Current workspace ({user.role})</label>
            <select id="role-select" value={role} onChange={handleRoleChange}>
              {allowedWorkspaces.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          </div>
        ) : (
          <div className="role-selector">
            <label>Account Role</label>
            <div style={{ padding: "8px 10px", fontSize: "13px", color: "#2563eb", fontWeight: 600 }}>
              {user.role} Portal
            </div>
          </div>
        )}

        <div className="nav-label">MENU</div>

        <nav className="sidebar-nav">
          {navigation[role].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                className={`nav-item ${activePage === item.label ? "active" : ""}`}
                onClick={() => {
                  setActivePage(item.label);
                  setSidebarOpen(false);
                }}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="ai-status">
            <div className="ai-status-icon">
              <Sparkles size={18} />
            </div>
            <div>
              <strong>AI Engine Active</strong>
              <span>Model serving enabled</span>
            </div>
            <span className="status-dot" />
          </div>

          <div className="profile" style={{ justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
              <div className="avatar">{initials}</div>
              <div className="profile-info">
                <strong>{user.name}</strong>
                <span>{user.role} Account</span>
              </div>
            </div>
            <button
              onClick={() => setConfirmLogout(true)}
              title="Log out"
              aria-label="Log out"
              style={{
                background: "transparent",
                border: "none",
                color: "#64748b",
                cursor: "pointer",
                padding: "4px",
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu" onClick={() => setSidebarOpen(true)}>
              <Menu size={22} />
            </button>
            <div>
              <span className="breadcrumb">Workspace / {role}</span>
              <h1>{activePage}</h1>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="search-box"
              onClick={() => setPaletteOpen(true)}
              style={{ cursor: "pointer", border: "1px solid #e2e8f0", background: "#fff" }}
            >
              <Search size={17} />
              <span style={{ flex: 1, textAlign: "left", color: "#94a3b8", fontSize: "13.5px" }}>
                Search or track ticket...
              </span>
              <kbd>⌘ K</kbd>
            </button>
            <button className="notification-button">
              <Bell size={19} />
              <span />
            </button>
            <div className="topbar-avatar">{initials}</div>
          </div>
        </header>

        <section className="page-content">
          <div className="welcome-section">
            <div>
              <span className="eyebrow">TICKETROUTER WORKSPACE</span>
              <h2>Welcome back, {user.name}</h2>
              <p>
                {role === "Customer"
                  ? "Submit new support requests, track live delivery updates, and view resolution notes."
                  : "Monitor support operations, ticket routing, user accounts, and resolution workflows."}
              </p>
            </div>
            <div className="date-display">
              <span>Today</span>
              <strong>
                {new Date().toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </strong>
            </div>
          </div>

          {role === "Manager" && activePage === "Overview" ? (
            <ManagerDashboard token={token} user={user} />
          ) : activePage === "All Tickets" || activePage === "My Tickets" ? (
            <AllTickets token={token} user={user} isStaff={isStaff} onTrack={openTracker} />
          ) : activePage === "Track Ticket" ? (
            <TrackTicket token={token} initialRef={trackRef} />
          ) : activePage === "Users & Audit" && isStaff ? (
            <AdminUsers token={token} currentUser={user} />
          ) : role === "Customer" && activePage === "Submit Ticket" ? (
            <SubmitTicket token={token} user={user} onTrack={openTracker} />
          ) : (
            <div className="placeholder-panel">
              <h3>{activePage}</h3>
              <p>Ready for your next module.</p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
