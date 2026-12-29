import { useEffect, useMemo, useState } from "react";
import { ArrowRight, MapPin, Search, X } from "lucide-react";

export default function CommandPalette({ open, onClose, pages, onNavigate, onTrack, tickets = [] }) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === "Escape" && open) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const trimmed = query.trim();
  const q = trimmed.toLowerCase();

  const matchingPages = useMemo(
    () => pages.filter((p) => !q || p.label.toLowerCase().includes(q)),
    [pages, q]
  );

  const matchingTickets = useMemo(() => {
    if (!q) return tickets.slice(0, 4);
    return tickets
      .filter((t) => `${t.ticket_number} ${t.subject} ${t.assigned_queue}`.toLowerCase().includes(q))
      .slice(0, 5);
  }, [tickets, q]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(15, 23, 42, 0.45)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding: "12vh 16px 16px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "540px",
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: "16px",
          boxShadow: "0 28px 70px rgba(15, 23, 42, 0.25)",
          overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "14px 16px", borderBottom: "1px solid #e2e8f0" }}>
          <Search size={18} color="#64748b" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page or type TKT-XXXXXXXX to track..."
            style={{ flex: 1, border: "none", outline: "none", fontSize: "14.5px", color: "#0f172a" }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && /^tkt-[a-z0-9]+$/i.test(trimmed)) {
                onTrack(trimmed.toUpperCase());
                onClose();
              }
            }}
          />
          <button
            type="button"
            onClick={onClose}
            style={{ border: "none", background: "none", color: "#64748b", cursor: "pointer", padding: "2px" }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ maxHeight: "360px", overflowY: "auto", padding: "10px" }}>
          {/^tkt-/i.test(trimmed) && (
            <button
              type="button"
              onClick={() => {
                onTrack(trimmed.toUpperCase());
                onClose();
              }}
              style={rowStyle}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 600, color: "#1d4ed8" }}>
                <MapPin size={15} /> Track {trimmed.toUpperCase()}
              </span>
              <ArrowRight size={14} color="#2563eb" />
            </button>
          )}

          {matchingPages.length > 0 && (
            <div style={groupLabel}>Navigation</div>
          )}
          {matchingPages.map((p) => {
            const Icon = p.icon;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  onNavigate(p.label);
                  onClose();
                }}
                style={rowStyle}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "9px", color: "#0f172a", fontWeight: 500 }}>
                  <Icon size={15} color="#64748b" /> {p.label}
                </span>
                <ArrowRight size={14} color="#94a3b8" />
              </button>
            );
          })}

          {matchingTickets.length > 0 && (
            <div style={groupLabel}>Quick Track Tickets</div>
          )}
          {matchingTickets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                onTrack(t.ticket_number);
                onClose();
              }}
              style={rowStyle}
            >
              <span style={{ textAlign: "left" }}>
                <strong style={{ fontSize: "13px", color: "#0f172a", display: "block" }}>{t.subject}</strong>
                <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                  {t.ticket_number} · {t.assigned_queue} · {t.status}
                </span>
              </span>
              <ArrowRight size={14} color="#94a3b8" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const groupLabel = {
  fontSize: "10.5px",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "#94a3b8",
  padding: "8px 10px 4px",
};

const rowStyle = {
  width: "100%",
  border: "none",
  background: "transparent",
  borderRadius: "9px",
  padding: "9px 10px",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  cursor: "pointer",
  fontSize: "13.5px",
};
