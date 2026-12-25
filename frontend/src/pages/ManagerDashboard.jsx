import { useEffect, useState } from "react";
import {
  Ticket,
  Clock3,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Activity,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

import {
  getDashboardSummary,
  getQueueReport,
  getTickets,
} from "../services/api";

const formatDate = (value) => {
  if (!value) return "—";
  return new Date(value.replace(" ", "T") + "Z").toLocaleString();
};

function MetricCard({ title, value, subtitle, icon: Icon }) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{title}</span>
        <div className="metric-icon"><Icon size={19} /></div>
      </div>
      <strong className="metric-value">{value ?? 0}</strong>
      <span className="metric-subtitle">{subtitle}</span>
    </div>
  );
}

export default function ManagerDashboard() {
  const [summary, setSummary] = useState(null);
  const [queues, setQueues] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDashboard() {
    setLoading(true);
    setError("");

    try {
      const [summaryData, queueData, ticketData] = await Promise.all([
        getDashboardSummary(),
        getQueueReport(),
        getTickets({ limit: 8 }),
      ]);

      setSummary(summaryData);
      setQueues(queueData.queues || []);
      setTickets(ticketData.tickets || []);
    } catch (err) {
      console.error("Dashboard loading error:", err);
      setError(
        err.response?.data?.detail ||
        err.message ||
        "Unable to connect to TicketRouter API."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  const stats = summary?.summary || {};

  return (
    <div className="dashboard">

      <div className="dashboard-heading">
        <div>
          <span className="eyebrow">OPERATIONS OVERVIEW</span>
          <h2>Support Dashboard</h2>
          <p>Monitor ticket volumes, routing and support team activity.</p>
        </div>

        <button className="refresh-button" onClick={loadDashboard}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="dashboard-error">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button onClick={loadDashboard}>Retry</button>
        </div>
      )}

      {loading && !summary ? (
        <div className="dashboard-loading">
          <RefreshCw size={20} className="spin" />
          Loading live dashboard data...
        </div>
      ) : (
        <>
          <div className="metrics-grid">
            <MetricCard
              title="Total Tickets"
              value={stats.total_tickets}
              subtitle="All submitted tickets"
              icon={Ticket}
            />
            <MetricCard
              title="Open Tickets"
              value={stats.open_tickets}
              subtitle="Awaiting agent action"
              icon={Clock3}
            />
            <MetricCard
              title="In Progress"
              value={stats.in_progress}
              subtitle="Currently being handled"
              icon={Activity}
            />
            <MetricCard
              title="Resolved"
              value={stats.resolved}
              subtitle="Successfully resolved"
              icon={CheckCircle2}
            />
            <MetricCard
              title="Manual Review"
              value={stats.needs_review}
              subtitle="Require human review"
              icon={AlertTriangle}
            />
          </div>

          <div className="dashboard-grid">

            <section className="content-card queue-card">
              <div className="card-heading">
                <div>
                  <h3>Tickets by Support Queue</h3>
                  <p>Current ticket distribution</p>
                </div>
                <span className="card-tag">Live data</span>
              </div>

              {queues.length === 0 ? (
                <div className="empty-state">No ticket data available.</div>
              ) : (
                <div className="chart-container">
                  <ResponsiveContainer width="100%" height={270}>
                    <BarChart
                      data={queues}
                      layout="vertical"
                      margin={{ left: 20, right: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis
                        type="category"
                        dataKey="queue"
                        width={145}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="total_tickets"
                        name="Tickets"
                        fill="#5273ce"
                        radius={[0, 5, 5, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="content-card queue-details-card">
              <div className="card-heading">
                <div>
                  <h3>Queue Performance</h3>
                  <p>Workload by support team</p>
                </div>
              </div>

              {queues.map((queue) => (
                <div className="queue-row" key={queue.queue}>
                  <div className="queue-row-top">
                    <strong>{queue.queue}</strong>
                    <span>{queue.total_tickets} tickets</span>
                  </div>
                  <div className="queue-progress">
                    <div
                      style={{
                        width: `${
                          stats.total_tickets
                            ? (queue.total_tickets / stats.total_tickets) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <div className="queue-meta">
                    <span>Open: {queue.open_tickets}</span>
                    <span>Resolved: {queue.resolved}</span>
                  </div>
                </div>
              ))}

              {queues.length === 0 && (
                <div className="empty-state">No queues available.</div>
              )}
            </section>
          </div>

          <section className="content-card recent-tickets-card">
            <div className="card-heading">
              <div>
                <h3>Recent Tickets</h3>
                <p>Latest customer support requests</p>
              </div>
              <span className="card-tag">{tickets.length} displayed</span>
            </div>

            <div className="table-scroll">
              <table className="ticket-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Subject</th>
                    <th>Assigned Queue</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>AI Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((ticket) => (
                    <tr key={ticket.id}>
                      <td className="ticket-number">{ticket.ticket_number}</td>
                      <td>
                        <strong>{ticket.subject}</strong>
                        <span className="table-secondary">
                          {ticket.customer_name}
                        </span>
                      </td>
                      <td>{ticket.assigned_queue || "Unassigned"}</td>
                      <td>
                        <span className={`priority priority-${ticket.priority.toLowerCase()}`}>
                          {ticket.priority}
                        </span>
                      </td>
                      <td>
                        <span className={`ticket-status status-${ticket.status.toLowerCase().replace(" ", "-")}`}>
                          {ticket.status}
                        </span>
                      </td>
                      <td>
                        {ticket.confidence == null
                          ? "—"
                          : `${(ticket.confidence * 100).toFixed(1)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {tickets.length === 0 && (
                <div className="empty-state">No tickets submitted yet.</div>
              )}
            </div>
          </section>

          <div className="dashboard-footer">
            <span>
              <span className="live-dot" /> Connected to TicketRouter API
            </span>
            <span>
              Average resolution time:{" "}
              {summary?.average_resolution_hours == null
                ? "Not available"
                : `${summary.average_resolution_hours} hours`}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
