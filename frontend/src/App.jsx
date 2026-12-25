import { useState } from "react";
import {
  LayoutDashboard,
  Ticket,
  Users,
  UserRound,
  Settings,
  ChartNoAxesCombined,
  Inbox,
  PlusCircle,
  Search,
  Bell,
  ChevronDown,
  Menu,
  X,
  Headset,
  Sparkles,
} from "lucide-react";

import ManagerDashboard from "./pages/ManagerDashboard";
import AllTickets from "./pages/AllTickets";
import SubmitTicket from "./pages/SubmitTicket";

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
    { label: "My Dashboard", icon: LayoutDashboard },
    { label: "My Tickets", icon: Ticket },
    { label: "Submit Ticket", icon: PlusCircle },
  ],
};

function App() {
  const [role, setRole] = useState("Manager");
  const [activePage, setActivePage] = useState("Overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleRoleChange = (event) => {
    const nextRole = event.target.value;
    setRole(nextRole);
    setActivePage(navigation[nextRole][0].label);
  };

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
          <button
            className="mobile-close"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <div className="role-selector">
          <label htmlFor="role-select">Current workspace</label>
          <select
            id="role-select"
            value={role}
            onChange={handleRoleChange}
          >
            <option>Manager</option>
            <option>Agent</option>
            <option>Customer</option>
          </select>
        </div>

        <div className="nav-label">MENU</div>

        <nav className="sidebar-nav">
          {navigation[role].map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.label}
                className={`nav-item ${
                  activePage === item.label ? "active" : ""
                }`}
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

          <div className="profile">
            <div className="avatar">SR</div>
            <div className="profile-info">
              <strong>Support Manager</strong>
              <span>{role} Account</span>
            </div>
            <ChevronDown size={17} />
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(true)}
            >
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

            <div className="topbar-avatar">SR</div>
          </div>
        </header>

        <section className="page-content">
          <div className="welcome-section">
            <div>
              <span className="eyebrow">TICKETROUTER WORKSPACE</span>
              <h2>Welcome back, Support Manager</h2>
              <p>
                Monitor support operations, ticket routing and team activity
                from one place.
              </p>
            </div>

            <div className="date-display">
              <span>Today</span>
              <strong>{new Date().toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}</strong>
            </div>
          </div>

          {role === "Manager" && activePage === "Overview" ? (
            <ManagerDashboard />
          ) : activePage === "All Tickets" && (role === "Manager" || role === "Agent") ? (
            <AllTickets />
          ) : role === "Customer" && activePage === "Submit Ticket" ? (
            <SubmitTicket />
          ) : (
            <div className="placeholder-panel">
              <h3>{activePage}</h3>
              <p>This workspace section will be implemented in the next development phase.</p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
