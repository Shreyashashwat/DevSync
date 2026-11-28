import { useState } from "react";
import axiosInstance from "../api/axiosInstance";

export default function AdminChatbotWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMsg = { role: "user", text: input };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await axiosInstance.post("/api/chat/ask", { question: input });
      setMessages((prev) => [...prev, { role: "bot", text: res.data.answer }]);
    } catch (e) {
      console.error("CHAT ERROR:", e.response?.data || e.message);
      setMessages((prev) => [...prev, { role: "bot", text: "⚠️ AI service unavailable" }]);
    } finally {
      setLoading(false);
    }
  };

  const bubble = (role) => ({
    display: "inline-block",
    maxWidth: "80%",
    padding: "0.55rem 0.8rem",
    borderRadius: "14px",
    fontSize: "var(--fs-sm)",
    lineHeight: 1.5,
    background: role === "user" ? "var(--brand)" : "var(--surface-2)",
    color: role === "user" ? "var(--brand-contrast)" : "var(--text)",
    border: role === "user" ? "none" : "1px solid var(--border)",
  });

  return (
    <>
      <button
        onClick={() => setOpen(!open)}
        aria-label="Open AI assistant"
        style={{
          position: "fixed", bottom: "1.5rem", right: "1.5rem", zIndex: 50,
          width: "3.4rem", height: "3.4rem", borderRadius: "50%",
          background: "var(--brand)", color: "var(--brand-contrast)",
          border: "none", cursor: "pointer", boxShadow: "var(--shadow-lg)",
          display: "grid", placeItems: "center", fontSize: "1.3rem",
        }}
      >
        {open ? "×" : "🤖"}
      </button>

      {open && (
        <div
          style={{
            position: "fixed", bottom: "5.5rem", right: "1.5rem", zIndex: 50,
            width: "min(22rem, calc(100vw - 2rem))", height: "26rem",
            background: "var(--surface)", border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)",
            display: "flex", flexDirection: "column", overflow: "hidden",
          }}
        >
          <div style={{
            padding: "0.8rem 1rem", background: "var(--surface-2)",
            borderBottom: "1px solid var(--border)", fontWeight: 700,
            fontFamily: "var(--font-display)", fontSize: "var(--fs-base)",
          }}>
            Admin AI assistant
          </div>

          <div style={{ flex: 1, padding: "0.85rem", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {messages.length === 0 && !loading && (
              <p className="muted" style={{ fontSize: "var(--fs-sm)", textAlign: "center", marginTop: "auto", marginBottom: "auto" }}>
                Ask anything about complaints, staff, or SLAs.
              </p>
            )}
            {messages.map((m, i) => (
              <div key={i} style={{ textAlign: m.role === "user" ? "right" : "left" }}>
                <span style={bubble(m.role)}>{m.text}</span>
              </div>
            ))}
            {loading && <p className="muted" style={{ fontSize: "var(--fs-sm)", fontStyle: "italic" }}>AI is thinking…</p>}
          </div>

          <div style={{ padding: "0.6rem", display: "flex", gap: "0.5rem", borderTop: "1px solid var(--border)" }}>
            <input
              className="input"
              placeholder="Ask anything…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
            />
            <button onClick={sendMessage} className="btn btn-primary">Send</button>
          </div>
        </div>
      )}
    </>
  );
}
