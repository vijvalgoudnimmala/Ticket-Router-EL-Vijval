import { useEffect, useState } from "react";
import { CheckCircle2, Lock, Send, Sparkles, X } from "lucide-react";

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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Live AI Routing Preview state
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);

  const customerName = user?.name || "Customer";
  const customerEmail = user?.email || "";

  useEffect(() => {
    const combined = `${subject} ${description}`.trim();
    if (combined.length < 8) {
      setPreview(null);
      setPreviewing(false);
      return;
    }

    setPreviewing(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/predict-preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject: subject.trim(), description: description.trim() }),
        });
        if (!res.ok) throw new Error("Preview unavailable");
        const data = await res.json();
        setPreview(data);
      } catch {
        setPreview(null);
      } finally {
        setPreviewing(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [subject, description]);

  useEffect(() => {
    if (!confirmOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape" && !submitting) setConfirmOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmOpen, submitting]);

  function handleFormSubmit(e) {
    e.preventDefault();
    setError("");
    if (subject.trim().length < 3 || description.trim().length < 5) {
      setError("Please enter a subject (3+ chars) and description (5+ chars).");
      return;
    }
    setConfirmOpen(true);
  }

  async function confirmAndSubmit() {
    setError("");
    setSubmitting(true);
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
      setSubject("");
      setDescription("");
      setPriority("Medium");
      setPreview(null);
      setConfirmOpen(false);
    } catch (err) {
      setError(err.message);
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ maxWidth: "720px", display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Confirm Submit Ticket Dialog Panel */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-dialog-title"
          onClick={() => !submitting && setConfirmOpen(false)}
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
              maxWidth: "460px",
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h3
                  id="submit-dialog-title"
                  style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0b1220" }}
                >
                  Confirm Ticket Submission
                </h3>
                <p style={{ margin: "3px 0 0", fontSize: "13px", color: "#64748b" }}>
                  Review your ticket details before sending it to AI routing.
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                aria-label="Close confirmation dialog"
                style={{ background: "transparent", border: "none", color: "#64748b", cursor: "pointer", padding: "2px" }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                padding: "14px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                fontSize: "13px",
              }}
            >
              <div style={summaryRow}>
                <span style={summaryLabel}>From</span>
                <strong style={summaryValue}>{customerName} ({customerEmail})</strong>
              </div>
              <div style={summaryRow}>
                <span style={summaryLabel}>Subject</span>
                <strong style={summaryValue}>{subject.trim()}</strong>
              </div>
              <div style={summaryRow}>
                <span style={summaryLabel}>Priority</span>
                <strong style={summaryValue}>{priority} — {SLA_LABEL[priority]}</strong>
              </div>
              {preview?.assigned_queue && (
                <div style={summaryRow}>
                  <span style={summaryLabel}>Predicted Queue</span>
                  <strong style={{ ...summaryValue, color: "#2563eb" }}>
                    {preview.assigned_queue} ({Math.round((preview.confidence || 0) * 100)}%)
                  </strong>
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px" }}>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                style={btnSecondary}
              >
                Back to Edit
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={confirmAndSubmit}
                style={{ ...btnPrimary, display: "inline-flex", alignItems: "center", gap: "8px" }}
              >
                <Send size={14} /> {submitting ? "Submitting..." : "Confirm & Submit"}
              </button>
            </div>
          </div>
        </div>
      )}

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
            Auto-routed to <strong>{created.assigned_queue}</strong> queue ({Math.round((created.confidence || 0) * 100)}% confidence · awaiting agent claim).
          </p>
          <div style={{ display: "flex", gap: "10px", marginTop: "4px" }}>
            {onTrack && (
              <button type="button" onClick={() => onTrack(created.ticket_number)} style={btnPrimary}>
                Track {created.ticket_number} →
              </button>
            )}
            <button type="button" onClick={() => setCreated(null)} style={btnSecondary}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleFormSubmit}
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

        {/* Live AI Routing Preview Card */}
        {(previewing || preview) && (
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #dbeafe",
              borderRadius: "12px",
              padding: "14px 16px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px", fontWeight: 700, color: "#1d4ed8" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Sparkles size={14} /> Live AI Routing Preview
              </span>
              <span style={{ color: "#64748b", fontWeight: 500 }}>
                {previewing
                  ? "Analyzing..."
                  : preview?.inference_latency_ms
                  ? `${preview.inference_latency_ms.toFixed(2)} ms`
                  : "Ready"}
              </span>
            </div>

            {preview && !previewing && (
              <>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                  <span style={{ color: "#334155" }}>Predicted Queue:</span>
                  <strong style={{ color: "#0b1220" }}>{preview.assigned_queue}</strong>
                  <span
                    style={{
                      fontSize: "11.5px",
                      fontWeight: 600,
                      padding: "2px 8px",
                      borderRadius: "999px",
                      background: preview.needs_review ? "#fef3c7" : "#ecfdf5",
                      color: preview.needs_review ? "#b45309" : "#047857",
                      border: `1px solid ${preview.needs_review ? "#fde68a" : "#a7f3d0"}`,
                    }}
                  >
                    {preview.needs_review
                      ? "Low confidence → Manual Review"
                      : `${Math.round((preview.confidence || 0) * 100)}% confident`}
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                  {(preview.top_predictions || []).slice(0, 2).map((p, idx) => {
                    const pct = Math.round((p.probability ?? p.confidence ?? 0) * 100);
                    return (
                      <div key={idx} style={{ display: "grid", gridTemplateColumns: "130px 1fr 40px", alignItems: "center", gap: "8px", fontSize: "12px" }}>
                        <span style={{ color: "#334155", fontWeight: idx === 0 ? 600 : 400 }}>{p.queue || p.label}</span>
                        <div style={{ height: "6px", borderRadius: "99px", background: "#e2e8f0", overflow: "hidden" }}>
                          <div style={{ width: `${pct}%`, height: "100%", borderRadius: "99px", background: idx === 0 ? "#2563eb" : "#94a3b8", transition: "width 0.3s ease" }} />
                        </div>
                        <span style={{ color: "#64748b", textAlign: "right" }}>{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {error && (
          <div style={{ padding: "10px 12px", borderRadius: "9px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13px" }}>
            {error}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="submit"
            disabled={submitting}
            style={{ ...btnPrimary, display: "inline-flex", alignItems: "center", gap: "8px" }}
          >
            <Send size={15} /> {submitting ? "Submitting..." : "Submit Ticket"}
          </button>
        </div>
      </form>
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
const summaryRow = {
  display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px",
};
const summaryLabel = { color: "#64748b", fontWeight: 500, flexShrink: 0 };
const summaryValue = { color: "#0b1220", fontWeight: 600, textAlign: "right" };
const btnPrimary = {
  padding: "10px 18px", borderRadius: "9px", border: "none",
  background: "#2563eb", color: "#fff", fontSize: "13.5px", fontWeight: 600, cursor: "pointer",
};
const btnSecondary = {
  padding: "10px 14px", borderRadius: "9px", border: "1px solid #cbd5e1",
  background: "#fff", color: "#334155", fontSize: "13px", fontWeight: 600, cursor: "pointer",
};
