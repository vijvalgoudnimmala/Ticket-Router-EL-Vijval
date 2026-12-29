import { useEffect, useState } from "react";
import { Shield, Trash2 } from "lucide-react";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://ticketrouter-api-vijval.onrender.com";

const ROLES = ["Customer", "Agent", "Manager", "Admin"];

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminUsers({ token, currentUser }) {
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      const [uRes, aRes] = await Promise.all([
        fetch(`${API_BASE}/api/admin/users`, { headers: authHeaders }),
        fetch(`${API_BASE}/api/admin/audit`, { headers: authHeaders }),
      ]);
      const uData = await uRes.json();
      if (!uRes.ok) throw new Error(uData.detail || `Users API returned ${uRes.status}`);
      setUsers(uData.users || []);
      if (aRes.ok) {
        const aData = await aRes.json();
        setLogs(aData.logs || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  async function changeRole(id, role) {
    setBusyId(id);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Role update failed");
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role: data.role } : u)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteUser(u) {
    if (!window.confirm(`Permanently delete ${u.name} (${u.email})? This cannot be undone.`)) return;
    setBusyId(u.id);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/admin/users/${u.id}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || `Delete failed (${res.status})`);
      }
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {error && (
        <div style={{ padding: "10px 14px", borderRadius: "9px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13px" }}>
          {error}
        </div>
      )}

      {/* User Records Table */}
      <div style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <h3 style={{ margin: 0, fontSize: "16px", color: "#0b1220", display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <Shield size={17} color="#2563eb" /> Registered Users ({users.length})
          </h3>
          <button onClick={loadAll} style={btnSecondary}>Refresh</button>
        </div>

        {loading ? (
          <p style={{ color: "#64748b", fontSize: "13.5px" }}>Loading users...</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0", color: "#64748b" }}>
                  <th style={thStyle}>Name</th>
                  <th style={thStyle}>Email</th>
                  <th style={thStyle}>Tickets</th>
                  <th style={thStyle}>Role</th>
                  <th style={thStyle}>Joined</th>
                  <th style={thStyle}>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={u.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={tdStyle}><strong>{u.name}</strong></td>
                      <td style={tdStyle}>{u.email}</td>
                      <td style={tdStyle}>{u.ticket_count ?? 0}</td>
                      <td style={tdStyle}>
                        <select
                          disabled={busyId === u.id || isSelf}
                          value={u.role}
                          onChange={(e) => changeRole(u.id, e.target.value)}
                          style={{ padding: "5px 8px", borderRadius: "7px", border: "1px solid #cbd5e1", fontSize: "12.5px", background: "#fff" }}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td style={{ ...tdStyle, color: "#64748b" }}>{formatDate(u.created_at)}</td>
                      <td style={tdStyle}>
                        {isSelf ? (
                          <span style={{ fontSize: "12px", color: "#94a3b8" }}>You (active)</span>
                        ) : (
                          <button
                            disabled={busyId === u.id}
                            onClick={() => deleteUser(u)}
                            style={btnDanger}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Permanent Deletion Audit Log */}
      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 12px", fontSize: "16px", color: "#0b1220" }}>
          Permanent Deletion Audit Log ({logs.length})
        </h3>
        {logs.length === 0 ? (
          <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
            No permanent deletions recorded yet.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {logs.map((l) => (
              <div
                key={l.id}
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  gap: "6px",
                  fontSize: "12.5px",
                }}
              >
                <div>
                  <span style={{ fontWeight: 700, color: l.entity_type === "user" ? "#b91c1c" : "#1d4ed8", textTransform: "uppercase", marginRight: "8px", fontSize: "11px" }}>
                    {l.entity_type}
                  </span>
                  <strong>{l.entity_ref}</strong> — <span style={{ color: "#475569" }}>{l.summary}</span>
                </div>
                <span style={{ color: "#64748b" }}>
                  by {l.deleted_by} · {formatDate(l.deleted_at)}
                </span>
              </div>
            ))}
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
const thStyle = { padding: "10px 8px", fontWeight: 600 };
const tdStyle = { padding: "11px 8px", color: "#1e293b" };
const btnSecondary = {
  padding: "7px 12px", borderRadius: "8px", border: "1px solid #cbd5e1",
  background: "#fff", color: "#334155", fontSize: "12px", fontWeight: 600, cursor: "pointer",
};
const btnDanger = {
  display: "inline-flex", alignItems: "center", gap: "5px",
  padding: "6px 10px", borderRadius: "7px", border: "1px solid #fecaca",
  background: "#fef2f2", color: "#b91c1c", fontSize: "12px", fontWeight: 600, cursor: "pointer",
};
