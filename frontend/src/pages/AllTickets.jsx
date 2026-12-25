
import { useEffect, useMemo, useState } from "react";
import {
  RefreshCw, Search, AlertCircle, ChevronDown, ChevronUp,
  Ticket, User, Mail, CalendarDays
} from "lucide-react";
import { getTickets } from "../services/api";

const STATUSES = ["Open", "In Progress", "Pending", "Resolved", "Closed"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export default function AllTickets() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [queue, setQueue] = useState("All");
  const [status, setStatus] = useState("All");
  const [priority, setPriority] = useState("All");
  const [selected, setSelected] = useState(null);

  async function loadTickets() {
    setLoading(true);
    setError("");
    try {
      const data = await getTickets({ limit: 200 });
      setTickets(data.tickets || []);
    } catch (err) {
      setError(err.response?.data?.detail || err.message || "Unable to load tickets.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTickets();
  }, []);

  const queues = useMemo(
    () => [...new Set(tickets.map(t => t.assigned_queue).filter(Boolean))].sort(),
    [tickets]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return tickets.filter(t => {
      const matchesSearch = !term || [
        t.ticket_number, t.subject, t.customer_name,
        t.customer_email, t.description
      ].some(value => String(value || "").toLowerCase().includes(term));

      return matchesSearch &&
        (queue === "All" || t.assigned_queue === queue) &&
        (status === "All" || t.status === status) &&
        (priority === "All" || t.priority === priority);
    });
  }, [tickets, search, queue, status, priority]);

  function formatDate(value) {
    if (!value) return "—";
    return new Date(value.replace(" ", "T") + "Z").toLocaleString("en-IN");
  }

  return (
    <div className="all-tickets-page">
      <div className="dashboard-heading">
        <div>
          <span className="eyebrow">SUPPORT OPERATIONS</span>
          <h2>All Tickets</h2>
          <p>View and track customer support requests across all queues.</p>
        </div>
        <button className="refresh-button" onClick={loadTickets} disabled={loading}>
          <RefreshCw size={15} className={loading ? "spin" : ""} />
          Refresh
        </button>
      </div>

      <div className="ticket-list-summary">
        <div>
          <Ticket size={19} />
          <span><strong>{tickets.length}</strong> total tickets loaded</span>
        </div>
        <span>{filtered.length} matching tickets</span>
      </div>

      <section className="content-card all-tickets-card">
        <div className="ticket-filters">
          <div className="ticket-search">
            <Search size={17} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search ticket, subject, customer..."
            />
          </div>

          <select value={queue} onChange={e => setQueue(e.target.value)}>
            <option value="All">All queues</option>
            {queues.map(q => <option key={q} value={q}>{q}</option>)}
          </select>

          <select value={status} onChange={e => setStatus(e.target.value)}>
            <option value="All">All statuses</option>
            {STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>

          <select value={priority} onChange={e => setPriority(e.target.value)}>
            <option value="All">All priorities</option>
            {PRIORITIES.map(p => <option key={p}>{p}</option>)}
          </select>
        </div>

        {error && (
          <div className="dashboard-error">
            <AlertCircle size={18} /> {error}
            <button onClick={loadTickets}>Retry</button>
          </div>
        )}

        {loading ? (
          <div className="dashboard-loading">
            <RefreshCw size={20} className="spin" /> Loading tickets...
          </div>
        ) : (
          <div className="table-scroll">
            <table className="ticket-table all-tickets-table">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Customer / Subject</th>
                  <th>Assigned Queue</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>AI Confidence</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(ticket => (
                  <tr key={ticket.id}>
                    <td className="ticket-number">{ticket.ticket_number}</td>
                    <td>
                      <strong>{ticket.subject}</strong>
                      <span className="table-secondary">{ticket.customer_name}</span>
                    </td>
                    <td>{ticket.assigned_queue || "Unassigned"}</td>
                    <td>
                      <span className={`priority priority-${(ticket.priority || "medium").toLowerCase()}`}>
                        {ticket.priority}
                      </span>
                    </td>
                    <td>
                      <span className={`ticket-status status-${(ticket.status || "open").toLowerCase().replaceAll(" ", "-")}`}>
                        {ticket.status}
                      </span>
                    </td>
                    <td>{ticket.confidence == null ? "—" : `${(ticket.confidence * 100).toFixed(1)}%`}</td>
                    <td>
                      <button
                        className="ticket-details-button"
                        onClick={() => setSelected(selected?.id === ticket.id ? null : ticket)}
                      >
                        {selected?.id === ticket.id ? "Hide" : "View"}
                        {selected?.id === ticket.id ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filtered.length === 0 && (
              <div className="empty-state">
                {tickets.length ? "No tickets match these filters." : "No tickets available yet."}
              </div>
            )}
          </div>
        )}

        {selected && (
          <div className="ticket-detail-panel">
            <div className="card-heading">
              <div>
                <h3>{selected.ticket_number} — Ticket Details</h3>
                <p>{selected.subject}</p>
              </div>
              <button className="ticket-details-button" onClick={() => setSelected(null)}>Close</button>
            </div>
            <div className="ticket-detail-grid">
              <div><User size={15}/> <span><b>Customer</b>{selected.customer_name}</span></div>
              <div><Mail size={15}/> <span><b>Email</b>{selected.customer_email}</span></div>
              <div><CalendarDays size={15}/> <span><b>Created</b>{formatDate(selected.created_at)}</span></div>
            </div>
            <div className="ticket-description">
              <b>Description</b>
              <p>{selected.description || "No description available."}</p>
            </div>
            <div className="ticket-detail-grid">
              <div><span><b>Predicted queue</b>{selected.predicted_queue || "—"}</span></div>
              <div><span><b>Assigned queue</b>{selected.assigned_queue || "—"}</span></div>
              <div><span><b>Manual review</b>{selected.needs_review ? "Yes" : "No"}</span></div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
