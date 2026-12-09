import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";
import StatCard from "../../components/StatCard";
import CommentSection from "../Citizen/CommentSection";
import "../../styles/dashboard.css";

function statusBadge(status) {
  const s = (status || "").toUpperCase();
  if (s === "RESOLVED") return "badge badge-ok";
  if (s === "CLOSED") return "badge badge-muted";
  if (s === "OPEN") return "badge badge-warn";
  return "badge badge-info";
}

const STATUS_STEPS = ["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];
const STATUS_LABELS = {
  OPEN: "Open",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export default function StaffDashboard() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(null);
  const [statusDraft, setStatusDraft] = useState({}); // transient slider position while dragging
  const [filters, setFilters] = useState({ status: "All", priority: "All" });
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("risk");
  const [stats, setStats] = useState(null);
  const [timeLefts, setTimeLefts] = useState({});
  const [userna, setUserna] = useState("");
  const [ratearr, setRatearr] = useState([]);
  const [rating, setRating] = useState(0);

  const [selectedComplaints, setSelectedComplaints] = useState([]);

  const [openComments, setOpenComments] = useState({});

  const toggleComments = (id) => {
    setOpenComments((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleComplaint = (id) => {
    setSelectedComplaints((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  useEffect(() => {
    const fetchComplaints = async () => {
      try {
        const res = await axiosInstance.get("/api/complaints");
        const complaintsData = Array.isArray(res.data) ? res.data : [];
        setComplaints(complaintsData);

        if (complaintsData.length === 0) {
          setUserna("Engineer");
          setRatearr([]);
        } else {
          const assigned = complaintsData.find((c) => c?.assigned_to?.username);
          setUserna(assigned?.assigned_to?.username || "Engineer");
          setRatearr(assigned?.assigned_to?.ratings || []);
        }

        const statsRes = await axiosInstance.get("/api/users/stats");
        setStats(statsRes.data);

        const initialTimes = {};
        complaintsData.forEach((c) => {
          initialTimes[c._id] = calculateTimeLeft(c.deadline);
        });
        setTimeLefts(initialTimes);

        setLoading(false);
      } catch (err) {
        console.error(err);
        alert("Failed to fetch complaints");
      }
    };

    fetchComplaints();
  }, []);

  useEffect(() => {
    if (!ratearr.length) {
      setRating(0);
      return;
    }
    const sum = ratearr.reduce((acc, r) => acc + (r.rating || 0), 0);
    setRating(sum / ratearr.length);
  }, [ratearr]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      const newTimes = {};
      complaints.forEach((c) => {
        newTimes[c._id] = calculateTimeLeft(c.deadline);
      });
      setTimeLefts(newTimes);
    }, 1000);

    return () => clearInterval(intervalId);
  }, [complaints]);

  const handleStatusChange = async (complaintId, newStatus) => {
    try {
      setUpdating(complaintId);
      await axiosInstance.patch("/api/complaints/status", {
        complaintId,
        status: newStatus,
      });
      setComplaints((prev) =>
        prev.map((c) => (c._id === complaintId ? { ...c, status: newStatus } : c))
      );
      setUpdating(null);
    } catch {
      alert("Failed to update status.");
      setUpdating(null);
    }
  };

  // Current slider index for a complaint (uses the dragging draft if present)
  const idxOf = (c) =>
    statusDraft[c._id] ?? Math.max(0, STATUS_STEPS.indexOf(c.status));

  // Commit the slider's position to the backend, then clear the draft
  const commitStatus = (c, idx) => {
    const next = STATUS_STEPS[idx];
    if (next && next !== c.status) handleStatusChange(c._id, next);
    setStatusDraft((d) => {
      const n = { ...d };
      delete n[c._id];
      return n;
    });
  };

  const filteredComplaints = complaints
    .filter(
      (c) =>
        (filters.status === "All" || c.status === filters.status) &&
        (filters.priority === "All" || c.priority === filters.priority) &&
        c.title.toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => {
      if (sortBy === "risk") return (b.sla_risk?.score || 0) - (a.sla_risk?.score || 0);
      if (sortBy === "latest") return new Date(b.createdAt) - new Date(a.createdAt);
      if (sortBy === "oldest") return new Date(a.createdAt) - new Date(b.createdAt);
      if (sortBy === "priority") {
        const order = { High: 3, Medium: 2, Low: 1 };
        return order[b.priority] - order[a.priority];
      }
      return 0;
    });

  if (loading) return <p className="state-center">Loading complaints…</p>;

  return (
    <div className="ds-container" style={{ paddingBlock: "1.75rem" }}>
      <div className="dash-header u-rise" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "1rem" }}>
        <div>
          <p className="eyebrow">Resolution team</p>
          <h1 className="dash-title">Welcome {userna}</h1>
          <p className="dash-sub">Manage and resolve the complaints assigned to you.</p>
        </div>
        <div className="info-pill" title={`${rating.toFixed(1)} of 5`}>
          <span aria-hidden="true" style={{ letterSpacing: "1px", color: "#f5a524" }}>
            {[1, 2, 3, 4, 5].map((i) => (i <= Math.round(rating) ? "★" : "☆")).join("")}
          </span>
          <strong style={{ color: "var(--text)" }}>{rating.toFixed(1)}</strong>
          <span className="muted">/ 5</span>
        </div>
      </div>

      {stats && (
        <div className="stat-grid" style={{ marginBottom: "1.5rem" }}>
          <StatCard label="Total assigned" value={stats.total} color="var(--brand)" />
          <StatCard label="Open" value={stats.open} color="var(--warn)" />
          <StatCard label="In progress" value={stats.inProgress} color="var(--info)" />
          <StatCard label="Resolved" value={stats.resolved} color="var(--ok)" />
          <StatCard label="Closed" value={stats.closed} color="var(--text-muted)" />
          <StatCard label="SLA breaches" value={stats.slaViolations} color="var(--danger)" />
        </div>
      )}

      {/* FILTER BAR */}
      <div className="card card-pad" style={{ marginBottom: "1.25rem" }}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <input
            type="text"
            placeholder="Search by title…"
            className="input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="select"
          >
            {["All", "OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            value={filters.priority}
            onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
            className="select"
          >
            {["All", "Low", "Medium", "High"].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="select">
            <option value="risk">SLA risk</option>
            <option value="latest">Latest</option>
            <option value="oldest">Oldest</option>
            <option value="priority">Priority</option>
          </select>
        </div>
      </div>

      {filteredComplaints.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state__title">No complaints match</p>
          <p className="empty-state__desc">Try adjusting your search or filters.</p>
        </div>
      ) : (
        <div className="complaint-list">
          {filteredComplaints.map((c) => {
            const timeLeft = timeLefts[c._id];
            const isOverdue = timeLeft?.total <= 0;

            return (
              <div key={c._id} className="complaint-card">
                <div className="complaint-top">
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={selectedComplaints.includes(c._id)}
                      onChange={() => toggleComplaint(c._id)}
                      style={{ width: "1.05rem", height: "1.05rem", accentColor: "var(--brand)" }}
                    />
                    <span className={statusBadge(c.status)}>{c.status}</span>
                  </label>
                  <button onClick={() => toggleComments(c._id)} className="btn btn-ghost btn-sm" aria-label="Toggle comments">
                    💬 {openComments[c._id] ? "Close" : "Comments"}
                  </button>
                </div>

                <h3 className="complaint-title">
                  {c.title}
                  {c.duplicate_count > 0 && (
                    <span className="badge badge-info" style={{ marginLeft: "0.5rem" }} title="Complaints merged into this one">
                      🔗 {c.duplicate_count}
                    </span>
                  )}
                  {c.duplicate_of && (
                    <span className="badge badge-muted" style={{ marginLeft: "0.5rem" }}>duplicate</span>
                  )}
                </h3>
                <p className="complaint-desc">{c.description}</p>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.75rem" }}>
                  {c.category && <span className="badge badge-muted">{c.category}</span>}
                  {c.priority && <span className="badge badge-muted">Priority: {c.priority}</span>}
                  {c.sla_risk && c.sla_risk.level !== "none" && (
                    <span
                      className={`risk-badge risk-${c.sla_risk.level}`}
                      title={c.sla_risk.reasons?.join(" · ")}
                    >
                      SLA risk: {c.sla_risk.score}
                    </span>
                  )}
                </div>

                {c.photo_url && (
                  <img
                    src={c.photo_url}
                    alt="Complaint upload"
                    style={{ marginTop: "0.9rem", width: "100%", maxHeight: "20rem", objectFit: "contain", borderRadius: "var(--radius-md)", border: "1px solid var(--border)", background: "var(--surface-2)" }}
                  />
                )}
                                {c.image_analysis?.analyzed && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginTop: "0.6rem" }}>
                    {c.image_analysis.verified === true && <span className="badge badge-ok">✓ Photo matches</span>}
                    {c.image_analysis.verified === false && <span className="badge badge-warn">⚠ Photo mismatch</span>}
                    {c.image_analysis.severity && (
                      <span className={`badge ${
                        c.image_analysis.severity === "High" ? "badge-danger"
                        : c.image_analysis.severity === "Medium" ? "badge-warn"
                        : "badge-muted"}`}>
                        Severity: {c.image_analysis.severity}
                      </span>
                    )}
                    {(c.image_analysis.tags || []).map((t) => (
                      <span key={t} className="badge badge-info">{t}</span>
                    ))}
                  </div>
                )}

                <div className="complaint-meta">
                  {timeLeft && (
                    <span className={`sla ${isOverdue ? "sla--over" : ""}`}>
                      {isOverdue
                        ? "⚠ Deadline passed"
                        : `⏱ ${timeLeft.days}d ${timeLeft.hours}h ${timeLeft.minutes}m ${timeLeft.seconds}s`}
                    </span>
                  )}

                  <div className="status-slider">
                    <div className="status-slider__head">
                      <span className="label" style={{ margin: 0 }}>Progress</span>
                      <span className={statusBadge(STATUS_STEPS[idxOf(c)])}>
                        {STATUS_LABELS[STATUS_STEPS[idxOf(c)]]}
                      </span>
                      {updating === c._id && <span className="muted">Saving…</span>}
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={STATUS_STEPS.length - 1}
                      step={1}
                      value={idxOf(c)}
                      disabled={updating === c._id}
                      aria-label="Update progress"
                      onChange={(e) =>
                        setStatusDraft((d) => ({ ...d, [c._id]: Number(e.target.value) }))
                      }
                      onMouseUp={(e) => commitStatus(c, Number(e.target.value))}
                      onTouchEnd={() => commitStatus(c, idxOf(c))}
                      onKeyUp={() => commitStatus(c, idxOf(c))}
                      className="status-range"
                      style={{ "--pct": `${(idxOf(c) / (STATUS_STEPS.length - 1)) * 100}%` }}
                    />
                    <div className="status-slider__ticks">
                      {STATUS_STEPS.map((s, i) => (
                        <button
                          key={s}
                          type="button"
                          disabled={updating === c._id}
                          className={`status-tick ${i <= idxOf(c) ? "is-done" : ""} ${
                            STATUS_STEPS[idxOf(c)] === s ? "is-current" : ""
                          }`}
                          onClick={() => handleStatusChange(c._id, s)}
                        >
                          {STATUS_LABELS[s]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {openComments[c._id] && (
                  <div className="comments">
                    <CommentSection complaintId={c._id} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// SLA TIMER
function calculateTimeLeft(deadline) {
  if (!deadline) return { total: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  const diff = new Date(deadline).getTime() - Date.now();
  return {
    total: diff,
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}
