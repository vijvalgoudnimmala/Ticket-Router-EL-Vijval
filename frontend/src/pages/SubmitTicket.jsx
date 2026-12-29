import { useState } from "react";
import { CheckCircle2, Lock, Send } from "lucide-react";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://ticketrouter-api-vijval.onrender.com";

const SLA_LABEL = {
  Urgent: "2 hours SLA",
  High: "6 hours SLA",
  Medium: "24 hours SLA",
  Low: "48 hours SLA",
};

export default function SubmitTicket({ token, user, onTrack }) {
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);

  const customerName = user?.name || "Customer";
  const customerEmail = user?.email || "";

  function openConfirm(e) {
    e.preventDefault();
    setError("");
    if (subject.trim().length < 3 || description.trim().length < 5) {
      setError("Please enter a subject (3+ chars) and description (5+ chars).");
      return;
    }
    setConfirmOpen(true);
  }

  async function confirmAndSubmit() {
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/tickets`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          subject: subject.trim(),
          description: description.trim(),
          customer_name: customerName,
          customer_email: customerEmail,
          priority,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Failed (${res.status})`);
      setCreated(data);
      setConfirmOpen(false);
      setSubject("");
      setDescription("");
      setPriority("Medium");
    } catch (err) {
      setError(err.message);
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ maxWidth: "700px", display: "flex", flexDirection: "column", gap: "16px" }}>
      {created && (
        <div
          style={{
            background: "#ecfdf5",
            border: "1px solid #a7f3d0",
            borderRadius: "14px",
            padding: "18px 20px",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#047857", fontWeight: 700 }}>
            <CheckCircle2 size={19} />
            Ticket Submitted — {created.ticket_number}
          </div>
          <p style={{ margin: 0, fontSize: "13.5px", color: "#065f46" }}>
            Auto-routed to <strong>{created.assigned_queue}</strong> ({Math.round((created.confidence || 0) * 100)}% confidence · {created.sla_hours}h SLA).
          </p>
          <div style={{ display: "flex", gap: "10px", marginTop: "4px" }}>
            {onTrack && (
              <button
                type="button"
                onClick={() => onTrack(created.ticket_number)}
                style={btnPrimary}
              >
                Track {created.ticket_number} →
              </button>
            )}
            <button type="button" onClick={() => setCreated(null)} style={btnSecondary}>
              Submit Another
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={openConfirm}
        style={{
          background: "#fff",
          border: "1px solid #e6ebf2",
          borderRadius: "16px",
          padding: "24px",
          boxShadow: "0 4px 16px rgba(15,23,42,0.03)",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
          <label style={labelStyle}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              Your Name <Lock size={12} color="#64748b" />
            </span>
            <input value={customerName} readOnly style={readonlyStyle} />
          </label>
          <label style={labelStyle}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              Your Email <Lock size={12} color="#64748b" />
            </span>
            <input value={customerEmail} readOnly style={readonlyStyle} />
          </label>
        </div>

        <label style={labelStyle}>
          Subject
          <input
            required
            minLength={3}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Brief summary (e.g., Unable to download invoice)"
            style={inputStyle}
          />
        </label>

        <label style={labelStyle}>
          Priority &amp; Target Response
          <select value={priority} onChange={(e) => setPriority(e.target.value)} style={inputStyle}>
            {Object.entries(SLA_LABEL).map(([p, sla]) => (
              <option key={p} value={p}>
                {p} — {sla}
              </option>
            ))}
          </select>
        </label>

        <label style={labelStyle}>
          Describe your issue
          <textarea
            required
            minLength={5}
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Include error messages, steps taken, or order details..."
            style={{ ...inputStyle, resize: "vertical" }}
          />
        </label>

        {error && (
          <div style={{ padding: "10px 12px", borderRadius: "9px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13px" }}>
            {error}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" style={{ ...btnPrimary, display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <Send size={15} /> Review &amp; Confirm Submit
          </button>
        </div>
      </form>

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div style={modalBg}>
          <div style={modalCard}>
            <span style={{ fontSize: "11px", fontWeight: 700, color: "#2563eb", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              Confirm Ticket Submission
            </span>
            <h3 style={{ margin: "6px 0 12px", color: "#0b1220", fontSize: "18px" }}>
              Ready to submit this request?
            </h3>
            <div style={confirmBox}>
              <div><strong>From:</strong> {customerName} ({customerEmail})</div>
              <div><strong>Priority:</strong> {priority} ({SLA_LABEL[priority]})</div>
              <div><strong>Subject:</strong> {subject}</div>
              <div style={{ color: "#475569", marginTop: "4px" }}>{description}</div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "16px" }}>
              <button type="button" onClick={() => setConfirmOpen(false)} style={btnSecondary}>
                Edit
              </button>
              <button type="button" disabled={submitting} onClick={confirmAndSubmit} style={btnPrimary}>
                {submitting ? "Submitting..." : "Confirm & Submit →"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const labelStyle = { display: "block", fontSize: "12.5px", fontWeight: 600, color: "#1e293b" };
const inputStyle = {
  width: "100%", boxSizing: "border-box", marginTop: "6px", padding: "10px 12px",
  borderRadius: "9px", border: "1px solid #cbd5e1", background: "#fff",
  color: "#0f172a", fontSize: "14px", outline: "none", fontFamily: "inherit",
};
const readonlyStyle = {
  ...inputStyle, background: "#f1f5f9", color: "#475569", cursor: "not-allowed",
};
const btnPrimary = {
  padding: "10px 16px", borderRadius: "9px", border: "none",
  background: "#2563eb", color: "#fff", fontSize: "13.5px", fontWeight: 600, cursor: "pointer",
};
const btnSecondary = {
  padding: "10px 14px", borderRadius: "9px", border: "1px solid #cbd5e1",
  background: "#fff", color: "#334155", fontSize: "13px", fontWeight: 600, cursor: "pointer",
};
const modalBg = {
  position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)",
  display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", zIndex: 50,
};
const modalCard = {
  width: "100%", maxWidth: "460px", background: "#fff", borderRadius: "16px",
  padding: "24px", boxShadow: "0 24px 60px rgba(15,23,42,0.2)",
};
const confirmBox = {
  background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px",
  padding: "12px 14px", fontSize: "13px", color: "#0f172a", display: "flex", flexDirection: "column", gap: "5px",
};
