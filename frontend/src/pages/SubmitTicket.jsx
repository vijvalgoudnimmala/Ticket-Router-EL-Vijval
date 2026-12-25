
import { useState } from "react";
import { Send, CheckCircle2, Sparkles, AlertCircle } from "lucide-react";
import { createTicket } from "../services/api";

export default function SubmitTicket() {
  const [form, setForm] = useState({
    customer_name: "",
    customer_email: "",
    subject: "",
    description: "",
    priority: "Medium",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const ticket = await createTicket(form);
      setResult(ticket);
      setForm({
        customer_name: "",
        customer_email: "",
        subject: "",
        description: "",
        priority: "Medium",
      });
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        err.message ||
        "Unable to submit ticket. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="submit-ticket-page">
      <div className="submit-ticket-heading">
        <div>
          <span className="eyebrow">CUSTOMER SUPPORT</span>
          <h2>How can we help you?</h2>
          <p>Describe your issue. Our AI engine will identify the right support team.</p>
        </div>
        <div className="submit-ai-indicator">
          <Sparkles size={18} />
          AI-powered routing
        </div>
      </div>

      {result && (
        <div className="ticket-success">
          <CheckCircle2 size={25} />
          <div>
            <strong>Ticket submitted successfully!</strong>
            <p>Your ticket number is <b>{result.ticket_number}</b>.</p>
            <div className="ticket-result-details">
              <span>Assigned queue: <b>{result.assigned_queue}</b></span>
              <span>AI prediction: <b>{result.predicted_queue}</b></span>
              <span>Confidence: <b>{(result.confidence * 100).toFixed(1)}%</b></span>
              <span>Status: <b>{result.status}</b></span>
            </div>
            {result.needs_review && (
              <p className="review-message">
                Your ticket has been sent for manual review.
              </p>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="submit-ticket-error">
          <AlertCircle size={18} />
          {typeof error === "string" ? error : JSON.stringify(error)}
        </div>
      )}

      <form className="submit-ticket-card" onSubmit={handleSubmit}>
        <div className="submit-form-section">
          <h3>Contact information</h3>
          <div className="submit-form-grid">
            <label>
              Customer name *
              <input
                required
                minLength={2}
                maxLength={100}
                value={form.customer_name}
                onChange={(e) => update("customer_name", e.target.value)}
                placeholder="Enter your full name"
              />
            </label>
            <label>
              Email address *
              <input
                required
                type="email"
                maxLength={200}
                value={form.customer_email}
                onChange={(e) => update("customer_email", e.target.value)}
                placeholder="you@example.com"
              />
            </label>
          </div>
        </div>

        <div className="submit-form-section">
          <h3>Issue details</h3>
          <label>
            Subject *
            <input
              required
              minLength={3}
              maxLength={200}
              value={form.subject}
              onChange={(e) => update("subject", e.target.value)}
              placeholder="Briefly describe your issue"
            />
          </label>

          <label>
            Description *
            <textarea
              required
              minLength={5}
              rows={6}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              placeholder="Explain what happened and how we can help..."
            />
          </label>

          <label className="priority-field">
            Priority
            <select
              value={form.priority}
              onChange={(e) => update("priority", e.target.value)}
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </label>
        </div>

        <div className="submit-form-footer">
          <span>* Required fields</span>
          <button type="submit" disabled={loading}>
            <Send size={16} />
            {loading ? "Submitting..." : "Submit support ticket"}
          </button>
        </div>
      </form>
    </div>
  );
}
