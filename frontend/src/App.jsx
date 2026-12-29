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
} from "lucide-react";

import ManagerDashboard from "./pages/ManagerDashboard";
import AllTickets from "./pages/AllTickets";
import SubmitTicket from "./pages/SubmitTicket";
import AuthPage from "./pages/AuthPage";
import "./App.css";

const navigation = {
  Manager: [
    { label: "Overview", icon: LayoutDashboard },
    { label: "All Tickets", icon: Ticket },
    { label: "Team Performance", icon: Users },
    { label: "Reports & Analytics", icon: ChartNoAxesCombined },
    { label: "Settings", icon: Settings },
  ],
  Agent: [
    { label: "My Workspace", icon: LayoutDashboard },
    { label: "My Tickets", icon: Inbox },
    { label: "All Tickets", icon: Ticket },
  ],
  Customer: [
    { label: "My Tickets", icon: Ticket },
    { label: "Submit Ticket", icon: PlusCircle },
  ],
};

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

  const [role, setRole] = useState(isStaff ? "Manager" : "Customer");
  const [activePage, setActivePage] = useState(
    isStaff ? navigation.Manager[0].label : navigation.Customer[0].label
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    const allowed = ["Admin", "Manager", "Agent"].includes(user.role);
    const nextRole = allowed ? "Manager" : "Customer";
    setRole(nextRole);
    setActivePage(navigation[nextRole][0].label);
  }, [user]);

  const handleAuth = (nextUser, nextToken) => {
    setUser(nextUser);
    setToken(nextToken);
  };

  const handleLogout = () => {
    localStorage.removeItem("tr_token");
    localStorage.removeItem("tr_user");
    setUser(null);
    setToken("");
  };

  const handleRoleChange = (event) => {
    if (!isStaff) return;
    const nextRole = event.target.value;
    setRole(nextRole);
    setActivePage(navigation[nextRole][0].label);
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

        {isStaff ? (
          <div className="role-selector">
            <label htmlFor="role-select">Current workspace</label>
            <select id="role-select" value={role} onChange={handleRoleChange}>
              <option>Manager</option>
              <option>Agent</option>
              <option>Customer</option>
            </select>
          </div>
        ) : (
          <div className="role-selector">
            <label>Account Role</label>
            <div style={{ padding: "8px 10px", fontSize: "13px", color: "#2563eb", fontWeight: 600 }}>
              Customer Portal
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
              onClick={handleLogout}
              title="Log out"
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
            <div className="search-box">
              <Search size={17} />
              <input placeholder="Search tickets..." />
              <kbd>⌘ K</kbd>
            </div>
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
                  ? "Submit new support requests and track updates on your tickets."
                  : "Monitor support operations, ticket routing, and team resolution from one place."}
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
            <AllTickets token={token} user={user} isStaff={isStaff} />
          ) : role === "Customer" && activePage === "Submit Ticket" ? (
            <SubmitTicket token={token} user={user} />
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
