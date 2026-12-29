import { useEffect, useState } from "react";
import { Eye, EyeOff, Headset } from "lucide-react";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://ticketrouter-api-vijval.onrender.com";

export default function AuthPage({ onAuth }) {
  const [slide, setSlide] = useState(0); // 0 = login, 1 = signup, 2 = forgot
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [apiState, setApiState] = useState("checking");

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/health`)
      .then((r) => r.json())
      .then((d) => {
        if (active) setApiState(d?.status === "healthy" ? "online" : "offline");
      })
      .catch(() => {
        if (active) setApiState("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  const goSlide = (idx) => {
    setSlide(idx);
    setError("");
    setNotice("");
  };

  async function handleAuth(mode, e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const body = mode === "login" ? { email, password } : { name, email, password };
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Authentication failed");
      localStorage.setItem("tr_token", data.token);
      localStorage.setItem("tr_user", JSON.stringify(data.user));
      onAuth(data.user, data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleReset(e) {
    e.preventDefault();
    setError("");
    setNotice("If an account exists for that email, contact your Admin to reset the password.");
  }

  const strength = (() => {
    let s = 0;
    if (password.length >= 6) s++;
    if (/[A-Z]/.test(password)) s++;
    if (/[0-9]/.test(password)) s++;
    if (/[^A-Za-z0-9]/.test(password)) s++;
    return s;
  })();
  const strengthColors = ["#ef4444", "#f59e0b", "#0ea5e9", "#10b981"];

  return (
    <div style={pageStyle}>
      <style>{`
        @keyframes trPulse { 0%,100% { transform:scale(1); opacity:.85 } 50% { transform:scale(1.35); opacity:1 } }
        @keyframes trShimmer { 0% { background-position:200% 0 } 100% { background-position:-200% 0 } }
      `}</style>

      <main style={gridStyle}>
        {/* Left Hero */}
        <section style={{ maxWidth: "450px" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "12px", marginBottom: "28px" }}>
            <div style={brandIconStyle}>
              <Headset size={21} />
            </div>
            <div>
              <strong style={{ display: "block", fontSize: "16px", color: "#0f172a" }}>TicketRouter</strong>
              <span style={{ display: "block", fontSize: "10px", fontWeight: 700, letterSpacing: "0.14em", color: "#64748b" }}>
                INTELLIGENT SUPPORT
              </span>
            </div>
          </div>

          <h1 style={h1Style}>
            Faster answers,{" "}
            <span style={{ background: "linear-gradient(90deg,#2563eb,#0ea5e9)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              zero guesswork.
            </span>
          </h1>
          <p style={{ margin: "0 0 26px", fontSize: "15.5px", lineHeight: 1.65, color: "#475569" }}>
            Every request is classified, prioritized, and routed to the right team automatically.
          </p>

          <div style={flowStripStyle}>
            <span style={flowNode}><span style={{ ...flowDot, background: "#2563eb" }} /> Ticket</span>
            <span style={flowLine} />
            <span style={flowNode}><span style={{ ...flowDot, background: "#0ea5e9", animationDelay: "0.7s" }} /> AI Router</span>
            <span style={flowLine} />
            <span style={flowNode}><span style={{ ...flowDot, background: "#10b981", animationDelay: "1.4s" }} /> Resolved</span>
          </div>

          <div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "7px 13px",
                borderRadius: "999px",
                fontSize: "12.5px",
                fontWeight: 600,
                background: apiState === "online" ? "#ecfdf5" : "#eff6ff",
                border: apiState === "online" ? "1px solid #a7f3d0" : "1px solid #dbeafe",
                color: apiState === "online" ? "#047857" : "#1d4ed8",
              }}
            >
              <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: "currentColor" }} />
              {apiState === "online"
                ? "API Online · Postgres Connected"
                : apiState === "offline"
                ? "Waking API..."
                : "Connecting to API..."}
            </div>
          </div>
        </section>

        {/* Right Sliding 3-Panel Card */}
        <section style={cardShellStyle}>
          {slide !== 2 && (
            <div style={segWrapStyle}>
              <div
                style={{
                  position: "absolute",
                  top: "4px",
                  bottom: "4px",
                  left: "4px",
                  width: "calc(50% - 4px)",
                  background: "#fff",
                  borderRadius: "8px",
                  boxShadow: "0 2px 8px rgba(15,23,42,0.08)",
                  transform: slide === 1 ? "translateX(100%)" : "translateX(0%)",
                  transition: "transform 0.38s cubic-bezier(0.22,1,0.36,1)",
                }}
              />
              <button type="button" onClick={() => goSlide(0)} style={segBtnStyle(slide === 0)}>
                Sign in
              </button>
              <button type="button" onClick={() => goSlide(1)} style={segBtnStyle(slide === 1)}>
                Create account
              </button>
            </div>
          )}

          <div style={{ overflow: "hidden", width: "100%" }}>
            <div
              style={{
                display: "flex",
                width: "300%",
                transform: `translateX(-${slide * 33.3333}%)`,
                transition: "transform 0.48s cubic-bezier(0.22,1,0.36,1)",
              }}
            >
              {/* Slide 0: Login */}
              <div style={slideStyle}>
                <h2 style={titleStyle}>Welcome back</h2>
                <p style={subStyle}>Sign in with your Customer, Agent, or Manager account.</p>
                <form onSubmit={(e) => handleAuth("login", e)} style={formStyle}>
                  <label style={labelStyle}>
                    Email
                    <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={inputStyle} />
                  </label>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                      <label style={{ ...labelStyle, margin: 0 }}>Password</label>
                      <button type="button" onClick={() => goSlide(2)} style={linkBtnStyle}>
                        Forgot password?
                      </button>
                    </div>
                    <div style={{ position: "relative" }}>
                      <input type={showPw ? "text" : "password"} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" style={{ ...inputStyle, marginTop: 0, paddingRight: "40px" }} />
                      <button type="button" onClick={() => setShowPw(!showPw)} style={eyeBtnStyle}>
                        {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                  {error && slide === 0 && <div style={errStyle}>{error}</div>}
                  <button type="submit" disabled={loading} style={btnStyle}>
                    {loading ? "Signing in..." : "Sign in →"}
                  </button>
                </form>
              </div>

              {/* Slide 1: Signup */}
              <div style={slideStyle}>
                <h2 style={titleStyle}>Create account</h2>
                <p style={subStyle}>Open a Customer account to submit and track tickets.</p>
                <form onSubmit={(e) => handleAuth("signup", e)} style={formStyle}>
                  <label style={labelStyle}>
                    Full name
                    <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" style={inputStyle} />
                  </label>
                  <label style={labelStyle}>
                    Email
                    <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={inputStyle} />
                  </label>
                  <div>
                    <label style={{ ...labelStyle, marginBottom: "6px" }}>Password</label>
                    <div style={{ position: "relative" }}>
                      <input type={showPw ? "text" : "password"} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" style={{ ...inputStyle, marginTop: 0, paddingRight: "40px" }} />
                      <button type="button" onClick={() => setShowPw(!showPw)} style={eyeBtnStyle}>
                        {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <div style={{ display: "flex", gap: "5px", marginTop: "7px" }}>
                      {[0, 1, 2, 3].map((i) => (
                        <span
                          key={i}
                          style={{
                            flex: 1,
                            height: "4px",
                            borderRadius: "99px",
                            background: i < strength ? strengthColors[Math.max(0, strength - 1)] : "#e2e8f0",
                            transition: "background 0.2s ease",
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  {error && slide === 1 && <div style={errStyle}>{error}</div>}
                  <button type="submit" disabled={loading} style={btnStyle}>
                    {loading ? "Creating..." : "Create account →"}
                  </button>
                </form>
              </div>

              {/* Slide 2: Forgot Password */}
              <div style={slideStyle}>
                <h2 style={titleStyle}>Reset password</h2>
                <p style={subStyle}>Enter your email to request a password reset.</p>
                <form onSubmit={handleReset} style={formStyle}>
                  <label style={labelStyle}>
                    Account email
                    <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={inputStyle} />
                  </label>
                  {notice && <div style={okStyle}>{notice}</div>}
                  <button type="submit" style={btnStyle}>Request reset</button>
                </form>
                <div style={{ marginTop: "14px", textAlign: "center" }}>
                  <button type="button" onClick={() => goSlide(0)} style={linkBtnStyle}>
                    ← Back to sign in
                  </button>
                </div>
              </div>
            </div>
          </div>

          <p style={footStyle}>Staff accounts (Manager &amp; Agent) are managed by the Admin.</p>
        </section>
      </main>
    </div>
  );
}

const pageStyle = {
  minHeight: "100vh",
  background:
    "radial-gradient(circle at 12% 14%, rgba(37,99,235,0.09), transparent 36%), radial-gradient(circle at 88% 82%, rgba(14,165,233,0.08), transparent 38%), #f5f7fb",
  color: "#0f172a",
  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};
const gridStyle = {
  minHeight: "100vh",
  maxWidth: "1120px",
  margin: "0 auto",
  padding: "40px 28px",
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
  alignItems: "center",
  gap: "56px",
};
const brandIconStyle = {
  width: "44px", height: "44px", borderRadius: "13px",
  background: "linear-gradient(135deg,#2563eb,#1d4ed8)", color: "#fff",
  display: "flex", alignItems: "center", justifyContent: "center",
  boxShadow: "0 12px 26px rgba(37,99,235,0.28)",
};
const h1Style = {
  margin: "0 0 14px", fontSize: "clamp(34px,4.5vw,50px)", lineHeight: 1.07,
  letterSpacing: "-0.035em", fontWeight: 800, color: "#0b1220",
};
const flowStripStyle = {
  display: "inline-flex", alignItems: "center", gap: "10px", padding: "12px 16px",
  background: "rgba(255,255,255,0.85)", border: "1px solid #e2e8f0", borderRadius: "14px",
  boxShadow: "0 10px 30px rgba(15,23,42,0.04)", marginBottom: "20px",
};
const flowNode = { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 600, color: "#1e293b" };
const flowDot = { width: "8px", height: "8px", borderRadius: "50%", animation: "trPulse 2.2s infinite ease-in-out" };
const flowLine = {
  width: "28px", height: "2px", borderRadius: "99px",
  background: "linear-gradient(90deg,#cbd5e1,#2563eb,#cbd5e1)", backgroundSize: "200% 100%",
  animation: "trShimmer 2.2s linear infinite",
};
const cardShellStyle = {
  width: "100%", maxWidth: "420px", justifySelf: "center",
  background: "rgba(255,255,255,0.96)", border: "1px solid #e2e8f0",
  borderRadius: "22px", padding: "28px 0 26px",
  boxShadow: "0 24px 64px rgba(15,23,42,0.08)", overflow: "hidden",
};
const segWrapStyle = {
  margin: "0 30px 22px", position: "relative", display: "grid",
  gridTemplateColumns: "1fr 1fr", padding: "4px", background: "#f1f5f9", borderRadius: "11px",
};
const segBtnStyle = (active) => ({
  position: "relative", zIndex: 1, border: "none", background: "transparent",
  padding: "9px", fontSize: "13px", fontWeight: 600, cursor: "pointer",
  color: active ? "#0f172a" : "#64748b",
});
const slideStyle = { width: "33.3333%", padding: "0 30px", flexShrink: 0, boxSizing: "border-box" };
const titleStyle = { margin: "0 0 6px", fontSize: "24px", fontWeight: 750, letterSpacing: "-0.02em", color: "#0b1220" };
const subStyle = { margin: "0 0 20px", fontSize: "13.5px", color: "#64748b" };
const formStyle = { display: "flex", flexDirection: "column", gap: "14px" };
const labelStyle = { display: "block", fontSize: "12.5px", fontWeight: 600, color: "#1e293b" };
const inputStyle = {
  width: "100%", boxSizing: "border-box", marginTop: "6px", padding: "11px 13px",
  borderRadius: "10px", border: "1px solid #cbd5e1", background: "#fff",
  color: "#0f172a", fontSize: "14px", outline: "none",
};
const eyeBtnStyle = {
  position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)",
  border: "none", background: "none", color: "#64748b", cursor: "pointer", display: "flex",
};
const linkBtnStyle = { border: "none", background: "none", padding: 0, fontSize: "12px", fontWeight: 600, color: "#2563eb", cursor: "pointer" };
const btnStyle = {
  marginTop: "4px", padding: "12px", borderRadius: "10px", border: "none",
  background: "linear-gradient(135deg,#2563eb,#1d4ed8)", color: "#fff",
  fontSize: "14px", fontWeight: 600, cursor: "pointer",
  boxShadow: "0 8px 20px rgba(37,99,235,0.22)",
};
const errStyle = { padding: "10px 12px", borderRadius: "9px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "12.5px" };
const okStyle = { padding: "10px 12px", borderRadius: "9px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", fontSize: "12.5px" };
const footStyle = {
  margin: "20px 30px 0", paddingTop: "14px", borderTop: "1px solid #f1f5f9",
  fontSize: "11.5px", color: "#64748b", textAlign: "center",
};
