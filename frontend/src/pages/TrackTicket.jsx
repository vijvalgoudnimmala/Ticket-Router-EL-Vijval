import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Search, Sparkles, UserCheck } from "lucide-react";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://ticketrouter-api-vijval.onrender.com";

function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function slaText(ticket) {
  if (!ticket?.sla_due_at) return null;
  if (["Resolved", "Closed"].includes(ticket.status)) {
    return { label: "SLA Met / Closed", color: "#047857", bg: "#ecfdf5", border: "#a7f3d0" };
  }
  const msLeft = new Date(ticket.sla_due_at).getTime() - Date.now();
  if (msLeft <= 0) {
    return { label: "SLA Overdue", color: "#b91c1c", bg: "#fef2f2", border: "#fecaca" };
  }
  const hrs = Math.floor(msLeft / 3600000);
  const mins = Math.floor((msLeft % 3600000) / 60000);
  return {
    label: `SLA Due in ${hrs}h ${mins}m`,
    color: hrs < 2 ? "#b45309" : "#1d4ed8",
    bg: hrs < 2 ? "#fef3c7" : "#eff6ff",
    border: hrs < 2 ? "#fde68a" : "#dbeafe",
  };
}

export default function TrackTicket({ token, initialRef = "" }) {
  const [query, setQuery] = useState(initialRef);
  const [data, setData] = useState(null);
  const [recentTickets, setRecentTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  async function loadRecent() {
    try {
      const res = await fetch(`${API_BASE}/api/tickets?limit=25`, { headers: authHeaders });
      if (res.ok) {
        const json = await res.json();
        setRecentTickets(json.tickets || []);
      }
    } catch {
      // silent fallback
    }
  }

  async function lookup(ref) {
    const cleaned = (ref || "").trim();
    if (!cleaned) return;
    setLoading(true);
    setError("");
    setData(null);
    setQuery(cleaned);
    try {
      const res = await fetch(`${API_BASE}/api/tickets/${encodeURIComponent(cleaned)}/track`, {
        headers: authHeaders,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || `Ticket not found (${res.status})`);
      setData(json);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecent();
  }, [token]);

  useEffect(() => {
    if (initialRef) {
      lookup(initialRef);
    }
  }, [initialRef]);

  const ticket = data?.ticket;
  const events = data?.events || [];
  const sla = slaText(ticket);

  return (
    <div style={{ maxWidth: "820px", display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Optional Direct Code Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(query);
        }}
        style={{
          display: "flex",
          gap: "10px",
          background: "#fff",
          border: "1px solid #e6ebf2",
          borderRadius: "14px",
          padding: "12px",
        }}
      >
        <div style={{ position: "relative", flex: 1 }}>
          <Search size={16} style={{ position: "absolute", left: "12px", top: "12px", color: "#94a3b8" }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ticket ID (e.g. TKT-8F3K9A2Q) or pick one below..."
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "10px 12px 10px 36px",
              borderRadius: "9px",
              border: "1px solid #cbd5e1",
              fontSize: "14px",
              outline: "none",
            }}
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          style={{
            padding: "10px 18px",
            borderRadius: "9px",
            border: "none",
            background: "#2563eb",
            color: "#fff",
            fontWeight: 600,
            fontSize: "13.5px",
            cursor: "pointer",
          }}
        >
          {loading ? "Loading..." : "Track"}
        </button>
      </form>

      {error && (
        <div style={{ padding: "12px 14px", borderRadius: "10px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13.5px" }}>
          {error}
        </div>
      )}

      {/* Selected Ticket Journey */}
      {ticket && (
        <>
          <div style={cardStyle}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "10px", marginBottom: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <strong style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "14px", color: "#0b1220" }}>
                  {ticket.ticket_number}
                </strong>
                <span style={chipStyle("#eff6ff", "#1d4ed8", "#dbeafe")}>{ticket.status}</span>
                <span style={chipStyle("#f1f5f9", "#334155", "#cbd5e1")}>{ticket.priority}</span>
                {ticket.assigned_agent && ticket.assigned_agent !== "Unassigned" ? (
                  <span style={{ ...chipStyle("#ecfdf5", "#047857", "#a7f3d0"), display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <UserCheck size={12} /> Handled by {ticket.assigned_agent}
                  </span>
                ) : (
                  <span style={chipStyle("#fef3c7", "#b45309", "#fde68a")}>Awaiting Agent Claim</span>
                )}
              </div>
              {sla && (
                <span style={{ ...chipStyle(sla.bg, sla.color, sla.border), display: "inline-flex", alignItems: "center", gap: "5px" }}>
                  <Clock size={12} /> {sla.label}
                </span>
              )}
            </div>

            <h3 style={{ margin: "0 0 6px", fontSize: "17px", color: "#0b1220" }}>{ticket.subject}</h3>
            <p style={{ margin: "0 0 10px", fontSize: "13.5px", color: "#475569", lineHeight: 1.55 }}>{ticket.description}</p>
            <div style={{ fontSize: "12.5px", color: "#64748b" }}>
              Customer: <strong>{ticket.customer_name}</strong> · Queue: <strong>{ticket.assigned_queue}</strong>
            </div>

            {Array.isArray(ticket.top_predictions) && ticket.top_predictions.length > 0 && (
              <div style={{ marginTop: "14px", padding: "12px 14px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px", fontWeight: 700, color: "#475569", marginBottom: "8px" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                    <Sparkles size={13} color="#2563eb" /> AI Routing Breakdown
                  </span>
                  <span>{ticket.inference_latency_ms ? `${ticket.inference_latency_ms.toFixed(2)} ms` : "ML Router"}</span>
                </div>
                {ticket.top_predictions.slice(0, 2).map((p, idx) => {
                  const pct = Math.round((p.probability ?? p.confidence ?? 0) * 100);
                  return (
                    <div key={idx} style={{ display: "grid", gridTemplateColumns: "135px 1fr 40px", alignItems: "center", gap: "10px", fontSize: "12px", marginBottom: idx === 0 ? "6px" : 0 }}>
                      <span style={{ color: "#1e293b", fontWeight: idx === 0 ? 600 : 400 }}>{p.queue || p.label}</span>
                      <div style={{ height: "6px", borderRadius: "99px", background: "#e2e8f0", overflow: "hidden" }}>
                        <div style={{ width: `${pct}%`, height: "100%", borderRadius: "99px", background: idx === 0 ? "#2563eb" : "#94a3b8" }} />
                      </div>
                      <span style={{ color: "#475569", textAlign: "right" }}>{pct}%</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Vertical Amazon-Style Timeline */}
          <div style={cardStyle}>
            <h4 style={{ margin: "0 0 18px", fontSize: "15px", color: "#0b1220" }}>Live Ticket Journey</h4>
            <div style={{ position: "relative", paddingLeft: "28px" }}>
              <div
                style={{
                  position: "absolute",
                  left: "9px",
                  top: "6px",
                  bottom: "10px",
                  width: "2px",
                  background: "linear-gradient(180deg, #10b981, #2563eb)",
                }}
              />
              {events.map((ev, i) => {
                const isLast = i === events.length - 1;
                const isResolved = ev.step.toLowerCase().includes("resolved");
                return (
                  <div key={ev.id || i} style={{ position: "relative", paddingBottom: isLast ? 0 : "20px" }}>
                    <div
                      style={{
                        position: "absolute",
                        left: "-28px",
                        top: "1px",
                        width: "20px",
                        height: "20px",
                        borderRadius: "50%",
                        background: isResolved ? "#10b981" : isLast ? "#2563eb" : "#fff",
                        border: `2px solid ${isResolved ? "#10b981" : "#2563eb"}`,
                        color: isResolved || isLast ? "#fff" : "#2563eb",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <CheckCircle2 size={11} />
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "4px" }}>
                      <strong style={{ fontSize: "14px", color: "#0b1220" }}>{ev.step}</strong>
                      <span style={{ fontSize: "12px", color: "#64748b" }}>{formatDate(ev.created_at)}</span>
                    </div>
                    {ev.detail && <p style={{ margin: "3px 0 2px", fontSize: "13px", color: "#475569" }}>{ev.detail}</p>}
                    <span style={{ fontSize: "11.5px", color: "#94a3b8" }}>Updated by: {ev.actor}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Easy-Pick Ticket List Below */}
      <div style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
          <h4 style={{ margin: 0, fontSize: "14.5px", color: "#0b1220" }}>
            Click a Ticket to Track ({recentTickets.length})
          </h4>
          <button
            type="button"
            onClick={loadRecent}
            style={{ border: "1px solid #cbd5e1", background: "#fff", borderRadius: "7px", padding: "5px 10px", fontSize: "12px", cursor: "pointer" }}
          >
            Refresh
          </button>
        </div>

        {recentTickets.length === 0 ? (
          <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>No tickets yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {recentTickets.map((t) => {
              const selected = ticket?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => lookup(t.ticket_number)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "12px 14px",
                    borderRadius: "11px",
                    border: selected ? "1.5px solid #2563eb" : "1px solid #e2e8f0",
                    background: selected ? "#eff6ff" : "#f8fafc",
                    cursor: "pointer",
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "11.5px", color: "#64748b", fontFamily: "JetBrains Mono, monospace", marginBottom: "2px" }}>
                      {t.ticket_number} · {t.assigned_queue}
                    </div>
                    <strong style={{ fontSize: "13.5px", color: "#0b1220" }}>{t.subject}</strong>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "11.5px", color: "#475569" }}>
                      {t.assigned_agent && t.assigned_agent !== "Unassigned" ? t.assigned_agent : "Unassigned"}
                    </span>
                    <span style={chipStyle(t.status === "Resolved" ? "#ecfdf5" : "#fff", t.status === "Resolved" ? "#047857" : "#1d4ed8", t.status === "Resolved" ? "#a7f3d0" : "#dbeafe")}>
                      {t.status}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const cardStyle = {
  background: "#ffffff",
  border: "1px solid #e6ebf2",
  borderRadius: "16px",
  padding: "20px 22px",
  boxShadow: "0 4px 16px rgba(15,23,42,0.03)",
};

function chipStyle(bg, color, border) {
  return {
    fontSize: "11.5px",
    fontWeight: 600,
    padding: "3px 9px",
    borderRadius: "999px",
    background: bg,
    color,
    border: `1px solid ${border}`,
  };
}
