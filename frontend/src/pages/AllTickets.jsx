import { useEffect, useMemo, useState } from "react";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://ticketrouter-api-vijval.onrender.com";

const DEFAULT_AGENTS = [
  "Unassigned",
  "Vijval (Manager)",
  "Tech Support Lead",
  "IT Support Agent",
  "Billing Specialist",
  "Product Specialist",
  "Customer Success",
];

const STATUS_BADGE = {
  Open: { bg: "#eff6ff", color: "#1d4ed8", border: "#dbeafe" },
  "In Progress": { bg: "#fef3c7", color: "#b45309", border: "#fde68a" },
  Pending: { bg: "#ffedd5", color: "#c2410c", border: "#fed7aa" },
  Resolved: { bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
  Closed: { bg: "#f1f5f9", color: "#475569", border: "#cbd5e1" },
};

export default function AllTickets({ token, isStaff }) {
  const [tickets, setTickets] = useState([]);
  const [agents, setAgents] = useState(DEFAULT_AGENTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [resolving, setResolving] = useState(null);
  const [resolutionNote, setResolutionNote] = useState("");

  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      const [tRes, aRes] = await Promise.all([
        fetch(`${API_BASE}/api/tickets?limit=100`, { headers: authHeaders }),
        fetch(`${API_BASE}/api/agents`).catch(() => null),
      ]);
      if (!tRes.ok) throw new Error(`API returned ${tRes.status}`);
      const tData = await tRes.json();
      setTickets(tData.tickets || []);
      if (aRes && aRes.ok) {
        const aData = await aRes.json();
        if (Array.isArray(aData.agents)) setAgents(aData.agents);
      }
    } catch (err) {
      setError(`Could not load tickets: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  async function patchTicket(id, body) {
    setBusyId(id);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/tickets/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Update failed (${res.status})`);
      setTickets((prev) => prev.map((t) => (t.id === id ? data : t)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteTicket(id) {
    if (!window.confirm(`Delete ticket #${id} permanently?`)) return;
    setBusyId(id);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/tickets/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      if (!res.ok && res.status !== 204) throw new Error(`Delete failed (${res.status})`);
      setTickets((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function submitResolution(e) {
    e.preventDefault();
    if (!resolving) return;
    await patchTicket(resolving.id, {
      status: "Resolved",
      resolution_note: resolutionNote.trim() || "Resolved by support team.",
      assigned_agent:
        resolving.assigned_agent === "Unassigned" ? "Vijval (Manager)" : resolving.assigned_agent,
    });
    setResolving(null);
    setResolutionNote("");
  }

  const filtered = useMemo(() => {
    return tickets.filter((t) => {
      if (statusFilter !== "All" && t.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${t.ticket_number || ""} ${t.subject} ${t.description} ${t.customer_name} ${t.assigned_queue}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, statusFilter, search]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ticket number, subject, customer, queue..."
          style={{ ...controlStyle, flex: 1, minWidth: "220px" }}
        />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={controlStyle}>
          <option value="All">All Statuses</option>
          {["Open", "In Progress", "Pending", "Resolved", "Closed"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <button onClick={loadAll} style={btnStyle("#ffffff", "#1e293b", "#cbd5e1")}>
          Refresh
        </button>
      </div>

      {error && (
        <div style={{ padding: "10px 14px", borderRadius: "9px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13px" }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={cardStyle}>Loading tickets from PostgreSQL...</div>
      ) : filtered.length === 0 ? (
        <div style={{ ...cardStyle, textAlign: "center", color: "#64748b" }}>No tickets found.</div>
      ) : (
        filtered.map((t) => {
          const badge = STATUS_BADGE[t.status] || STATUS_BADGE.Open;
          return (
            <div key={t.id} style={{ ...cardStyle, display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "16px" }}>
              <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: "6px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>
                    {t.ticket_number || `#${t.id}`}
                  </span>
                  <span style={{ fontSize: "11.5px", fontWeight: 600, padding: "2px 9px", borderRadius: "999px", background: badge.bg, color: badge.color, border: `1px solid ${badge.border}` }}>
                    {t.status}
                  </span>
                  <span style={{ fontSize: "11.5px", fontWeight: 500, padding: "2px 8px", borderRadius: "6px", background: "#f1f5f9", color: "#334155" }}>
                    {t.assigned_queue} · <strong style={{ color: "#2563eb" }}>{Math.round((t.confidence || 0) * 100)}%</strong>
                  </span>
                  <span style={{ fontSize: "12px", color: "#64748b" }}>{t.priority}</span>
                </div>

                <h3 style={{ margin: 0, fontSize: "15px", color: "#0b1220" }}>{t.subject}</h3>
                <p style={{ margin: 0, fontSize: "13px", color: "#475569", lineHeight: 1.5 }}>{t.description}</p>
                <span style={{ fontSize: "12px", color: "#64748b" }}>
                  Customer: {t.customer_name} ({t.customer_email}) · Agent: {t.assigned_agent || "Unassigned"}
                </span>

                {t.resolution_note && (
                  <div style={{ marginTop: "6px", padding: "8px 10px", borderRadius: "8px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", fontSize: "12px" }}>
                    <strong>Resolution:</strong> {t.resolution_note}
                  </div>
                )}
              </div>

              {isStaff && (
                <div style={{ width: "210px", display: "flex", flexDirection: "column", gap: "8px" }}>
                  <label style={{ fontSize: "10.5px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    Assign Agent
                    <select
                      disabled={busyId === t.id}
                      value={t.assigned_agent || "Unassigned"}
                      onChange={(e) => patchTicket(t.id, { assigned_agent: e.target.value })}
                      style={{ ...controlStyle, width: "100%", marginTop: "4px" }}
                    >
                      {agents.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </label>

                  <div style={{ display: "flex", gap: "8px" }}>
                    {t.status !== "Resolved" ? (
                      <button
                        disabled={busyId === t.id}
                        onClick={() => {
                          setResolving(t);
                          setResolutionNote(t.resolution_note || "");
                        }}
                        style={{ ...btnStyle("#ecfdf5", "#047857", "#a7f3d0"), flex: 1 }}
                      >
                        Resolve
                      </button>
                    ) : (
                      <button
                        disabled={busyId === t.id}
                        onClick={() => patchTicket(t.id, { status: "Open" })}
                        style={{ ...btnStyle("#f8fafc", "#334155", "#cbd5e1"), flex: 1 }}
                      >
                        Reopen
                      </button>
                    )}
                    <button
                      disabled={busyId === t.id}
                      onClick={() => deleteTicket(t.id)}
                      style={btnStyle("#fef2f2", "#b91c1c", "#fecaca")}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}

      {resolving && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "16px" }}>
          <form onSubmit={submitResolution} style={{ width: "100%", maxWidth: "420px", background: "#fff", borderRadius: "16px", padding: "22px", boxShadow: "0 24px 60px rgba(15,23,42,0.2)", display: "flex", flexDirection: "column", gap: "12px" }}>
            <div>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "#2563eb", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                Resolve {resolving.ticket_number || `#${resolving.id}`}
              </span>
              <h3 style={{ margin: "4px 0 0", color: "#0b1220", fontSize: "16px" }}>{resolving.subject}</h3>
            </div>
            <textarea
              required
              rows={4}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="Write how this ticket was resolved (visible to customer)..."
              style={{ ...controlStyle, width: "100%", boxSizing: "border-box", resize: "vertical" }}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" onClick={() => setResolving(null)} style={btnStyle("#f8fafc", "#334155", "#cbd5e1")}>
                Cancel
              </button>
              <button type="submit" style={btnStyle("#2563eb", "#ffffff", "#2563eb")}>
                Mark Resolved
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

const cardStyle = {
  background: "#ffffff",
  border: "1px solid #e6ebf2",
  borderRadius: "14px",
  padding: "16px 18px",
  color: "#0f172a",
  boxShadow: "0 4px 14px rgba(15,23,42,0.03)",
};

const controlStyle = {
  padding: "9px 11px",
  borderRadius: "9px",
  border: "1px solid #cbd5e1",
  background: "#ffffff",
  color: "#0f172a",
  fontSize: "13px",
  outline: "none",
};

function btnStyle(bg, color, border) {
  return {
    padding: "8px 12px",
    borderRadius: "8px",
    background: bg,
    color,
    border: `1px solid ${border}`,
    fontSize: "12px",
    fontWeight: 600,
    cursor: "pointer",
  };
}
