import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";
import { useNavigate } from "react-router-dom";
import StatCard from "../../components/StatCard";
import CreateUserForm from "../../components/CreateUserForm";
import BulkUserUpload from "../../components/BulkUserUpload";
import AdminChatbotWidget from "../../components/AdminChatbotWidget";
import ComplaintsChart from "../../components/ComplaintChart";
import CommentSection from "../Citizen/CommentSection";
import "../../styles/dashboard.css";

function statusBadge(status) {
  const s = (status || "").toUpperCase();
  if (s === "RESOLVED") return "badge badge-ok";
  if (s === "CLOSED") return "badge badge-muted";
  if (s === "OPEN") return "badge badge-warn";
  return "badge badge-info";
}

const NAV = [
  { key: "dashboard", label: "Overview" },
  { key: "complaints", label: "Complaints" },
  { key: "users", label: "Add people" },
  { key: "staff-performance", label: "Team" },
  { key: "bulk", label: "Bulk upload" },
];

const AdminDashboard = () => {
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [complaints, setComplaints] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [assignData, setAssignData] = useState({ complaintId: "", staffId: "" });
  const [timeLefts, setTimeLefts] = useState({});
  const [stats, setStats] = useState(null);
  const [activeView, setActiveView] = useState("dashboard");
  const [selectedComplaints, setSelectedComplaints] = useState([]);
  const navigate = useNavigate();
  const [openComments, setOpenComments] = useState({});

  const [sortBy, setSortBy] = useState("name");
  const [searchTerm, setSearchTerm] = useState("");
  const [staffList2, setStaffList2] = useState([]);

  // Complaints view: search + status filter
  const [cSearch, setCSearch] = useState("");
  const [cStatus, setCStatus] = useState("All");
  const visibleComplaints = complaints.filter(
    (c) =>
      (cStatus === "All" || c.status === cStatus) &&
      (c.title || "").toLowerCase().includes(cSearch.toLowerCase())
  );

  const toggleComments = (id) => {
    setOpenComments((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleComplaint = (id) => {
    setSelectedComplaints((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // ----- Merge / duplicate handling -----
  const [mergeFor, setMergeFor] = useState(null);     // complaint id whose candidates are shown
  const [mergeCands, setMergeCands] = useState([]);
  const [mergeLoading, setMergeLoading] = useState(false);
  const [removingIds, setRemovingIds] = useState([]); // rows animating out after a merge

  const findMerges = async (complaint) => {
    if (mergeFor === complaint._id) {
      setMergeFor(null);
      setMergeCands([]);
      return;
    }
    setMergeFor(complaint._id);
    setMergeCands([]);
    setMergeLoading(true);
    try {
      const res = await axiosInstance.post("/api/complaints/check-duplicates", {
        title: complaint.title,
        description: complaint.description,
        latitude: complaint.location?.latitude,
        longitude: complaint.location?.longitude,
        excludeId: complaint._id,
      });
      setMergeCands(res.data?.matches || []);
    } catch {
      setMergeCands([]);
    } finally {
      setMergeLoading(false);
    }
  };

  const doMerge = async (dupId, primaryId) => {
    if (!window.confirm("Mark this complaint as a duplicate of the selected one? It will be merged and removed from the list.")) return;
    try {
      await axiosInstance.patch(`/api/complaints/${dupId}/merge`, { primaryId });

      // Bump the primary's merge count locally so its 🔗 badge updates immediately.
      setComplaints((prev) =>
        prev.map((c) =>
          c._id === primaryId
            ? { ...c, duplicate_count: (c.duplicate_count || 0) + 1 }
            : c
        )
      );

      setMergeFor(null);
      setMergeCands([]);

      // Animate the duplicate row out, then remove it from the list.
      setRemovingIds((ids) => [...ids, dupId]);
      setTimeout(() => {
        setComplaints((prev) => prev.filter((c) => c._id !== dupId));
        setRemovingIds((ids) => ids.filter((x) => x !== dupId));
      }, 450);
    } catch (err) {
      alert("Merge failed: " + (err.response?.data?.message || err.message));
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        alert("Please login first");
        navigate("/login");
        return;
      }

      try {
        const dashboardRes = await axiosInstance.get("/api/dashboard/admin");
        setUsername(dashboardRes.data.msg.replace("Welcome admin ", ""));

        const complaintRes = await axiosInstance.get("/api/complaints");
        const fetchedComplaints = Array.isArray(complaintRes.data) ? complaintRes.data : [];
        setComplaints(fetchedComplaints);

        const initialTimes = {};
        fetchedComplaints.forEach((c) => {
          initialTimes[c._id] = calculateTimeLeft(c.deadline);
        });
        setTimeLefts(initialTimes);

        const staffRes = await axiosInstance.get("/api/users/staff");
        setStaffList(staffRes.data || []);
        const processed = (staffRes.data || []).map((staff) => {
          const ratings = staff.ratings || [];
          const averageRating =
            ratings.length > 0
              ? ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length
              : 0;
          const totalRatings = ratings.length;
          const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
          ratings.forEach((r) => {
            distribution[r.rating] = (distribution[r.rating] || 0) + 1;
          });
          return { ...staff, averageRating, totalRatings, distribution };
        });
        setStaffList2(processed);

        const adminStats = await axiosInstance.get("/api/users/admin/stats");
        setStats(adminStats.data || []);
        setLoading(false);
      } catch (err) {
        alert("Authorization failed");
        navigate("/login");
      }
    };

    fetchData();
  }, [navigate]);

  const filteredAndSortedStaff = staffList2
    .filter(
      (staff) =>
        (staff.username || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        (staff.email || "").toLowerCase().includes(searchTerm.toLowerCase())
    )
    .sort((a, b) => {
      switch (sortBy) {
        case "name":
          return a.username.localeCompare(b.username);
        case "rating-high":
          return b.averageRating - a.averageRating;
        case "rating-low":
          return a.averageRating - b.averageRating;
        case "total-ratings":
          return b.totalRatings - a.totalRatings;
        default:
          return 0;
      }
    });

  const renderStars = (rating) => (
    <span className="stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (i <= Math.round(rating) ? "★" : "☆")).join("")}
    </span>
  );

  const generateReport = () => {
    const reportData = staffList2.map((staff) => ({
      Name: staff.username,
      Email: staff.email,
      "Avg Rating": staff.averageRating.toFixed(1),
      "Total Ratings": staff.totalRatings,
      "5★": staff.distribution[5],
      "4★": staff.distribution[4],
      "3★": staff.distribution[3],
      "2★": staff.distribution[2],
      "1★": staff.distribution[1],
    }));
    const headers = Object.keys(reportData[0] || {});
    const csv = [
      headers.join(","),
      ...reportData.map((row) => headers.map((h) => JSON.stringify(row[h])).join(",")),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Staff_Performance_Report.csv";
    a.click();
  };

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

  const handleAssign = async () => {
    if (!assignData.complaintId || !assignData.staffId) return alert("Select complaint & staff");

    try {
      const res = await axiosInstance.patch("/api/complaints/assign", assignData);
      alert(res.data.message);
      setComplaints((prev) =>
        prev.map((c) => (c._id === res.data.complaint._id ? res.data.complaint : c))
      );
      setAssignData({ complaintId: "", staffId: "" });
    } catch {
      alert("Assign failed");
    }
  };

  const handleBulkAssign = async () => {
    if (!assignData.staffId || selectedComplaints.length === 0) {
      return alert("Select staff and complaints");
    }

    try {
      const res = await axiosInstance.patch("/api/complaints/assign-bulk", {
        staffId: assignData.staffId,
        complaintIds: selectedComplaints,
      });
      alert(`✅ Assigned ${res.data.updated} complaints`);
      setSelectedComplaints([]);
      setActiveView("dashboard");
    } catch (err) {
      alert("Bulk assignment failed");
    }
  };

  if (loading) return <p className="state-center">Loading admin dashboard…</p>;

  return (
    <div className="dash">
      {/* SIDEBAR */}
      <aside className="dash-side">
        <p className="dash-side__brand">Management panel</p>
        <div className="info-pill" style={{ margin: "0 0.25rem 1rem", width: "fit-content" }}>
          👑 <strong style={{ color: "var(--text)" }}>{username}</strong>
        </div>
        <nav className="dash-nav">
          {NAV.map((n) => (
            <button
              key={n.key}
              onClick={() => setActiveView(n.key)}
              className={`nav-item ${activeView === n.key ? "is-active" : ""}`}
            >
              {n.label}
            </button>
          ))}
        </nav>
      </aside>

      {/* MAIN */}
      <main className="dash-main">
        {activeView === "bulk" && (
          <div className="u-rise" style={{ maxWidth: "32rem" }}>
            <div className="dash-header">
              <h1 className="dash-title">Bulk upload</h1>
            </div>
            <div className="card card-pad">
              <BulkUserUpload />
            </div>
          </div>
        )}

        {activeView === "dashboard" && (
          <div className="u-rise">
            <div className="dash-header">
              <p className="eyebrow">Overview</p>
              <h1 className="dash-title">Operations at a glance</h1>
            </div>

            {stats && (
              <div className="stat-grid" style={{ marginBottom: "1.75rem" }}>
                <StatCard label="Total complaints" value={stats.total} color="var(--brand)" />
                <StatCard label="Open" value={stats.open} color="var(--warn)" />
                <StatCard label="In progress" value={stats.inProgress} color="var(--info)" />
                <StatCard label="Resolved" value={stats.resolved} color="var(--ok)" />
                <StatCard label="Closed" value={stats.closed} color="var(--text-muted)" />
                <StatCard label="SLA violations" value={stats.slaViolations} color="var(--danger)" />
              </div>
            )}

            {/* ASSIGN */}
            <div className="card card-pad" style={{ marginBottom: "1.75rem" }}>
              <h2 className="section-title" style={{ marginBottom: "1rem" }}>Assign a complaint</h2>
              <div className="assign-grid">
                <div className="field">
                  <label className="label">Complaint</label>
                  <select
                    value={assignData.complaintId}
                    onChange={(e) => setAssignData({ ...assignData, complaintId: e.target.value })}
                    className="select"
                  >
                    <option value="">Select complaint</option>
                    {complaints.filter((c) => !c.assigned_to).map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.title} — ({c.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label">Team member</label>
                  <select
                    value={assignData.staffId}
                    onChange={(e) => setAssignData({ ...assignData, staffId: e.target.value })}
                    className="select"
                  >
                    <option value="">Select team member</option>
                    {staffList.map((s) => (
                      <option key={s._id} value={s._id}>{s.username}</option>
                    ))}
                  </select>
                </div>
                <button onClick={handleAssign} className="btn btn-primary">Assign</button>
              </div>
            </div>

            {/* Chart */}
            <ComplaintsChart complaints={complaints} />
          </div>
        )}

        {activeView === "complaints" && (
          <div className="u-rise">
            <div className="dash-header">
              <p className="eyebrow">Queue</p>
              <h1 className="dash-title">All complaints</h1>
              <p className="dash-sub">
                {visibleComplaints.length} of {complaints.length} shown
                {cStatus !== "All" ? ` · ${cStatus}` : ""}
              </p>
            </div>

            {/* Filter toolbar */}
            <div className="card card-pad" style={{ marginBottom: "1rem" }}>
              <div className="toolbar" style={{ marginBottom: 0 }}>
                <input
                  className="input"
                  placeholder="Search by title…"
                  value={cSearch}
                  onChange={(e) => setCSearch(e.target.value)}
                />
                <select className="select" value={cStatus} onChange={(e) => setCStatus(e.target.value)}>
                  {["All", "OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Contextual bulk-action bar — only when rows are selected */}
            {selectedComplaints.length > 0 && (
              <div className="bulk-bar">
                <span className="bulk-bar__count">{selectedComplaints.length} selected</span>
                <div className="bulk-bar__actions">
                  <select
                    className="select"
                    value={assignData.staffId}
                    onChange={(e) => setAssignData({ ...assignData, staffId: e.target.value })}
                  >
                    <option value="">Assign to…</option>
                    {staffList.map((s) => (
                      <option key={s._id} value={s._id}>{s.username}</option>
                    ))}
                  </select>
                  <button onClick={handleBulkAssign} className="btn btn-primary btn-sm">Assign</button>
                  <button onClick={() => setSelectedComplaints([])} className="btn btn-ghost btn-sm">Clear</button>
                </div>
              </div>
            )}

            <div className="card">
              <div className="table-wrap">
                <table className="dtable">
                  <thead>
                    <tr>
                      <th style={{ width: "2.5rem" }}>
                        <input
                          type="checkbox"
                          checked={visibleComplaints.length > 0 && selectedComplaints.length === visibleComplaints.length}
                          onChange={(e) =>
                            setSelectedComplaints(e.target.checked ? visibleComplaints.map((c) => c._id) : [])
                          }
                        />
                      </th>
                      <th>Title</th>
                      <th>Status</th>
                      <th>Assigned to</th>
                      <th>Category</th>
                      <th>Deadline</th>
                      <th>Comments</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleComplaints.length === 0 && (
                      <tr>
                        <td colSpan={7}>
                          <div className="empty-state" style={{ padding: "2.5rem 0" }}>
                            <p className="empty-state__title">No complaints match</p>
                            <p className="empty-state__desc">Try a different search or status filter.</p>
                          </div>
                        </td>
                      </tr>
                    )}
                    {visibleComplaints.map((c) => {
                      const tl = timeLefts[c._id];
                      const overdue = !(tl?.total > 0);
                      return (
                        <React.Fragment key={c._id}>
                          <tr className={removingIds.includes(c._id) ? "row-removing" : ""}>
                            <td>
                              <input
                                type="checkbox"
                                checked={selectedComplaints.includes(c._id)}
                                onChange={() => toggleComplaint(c._id)}
                              />
                            </td>
                            <td className="cell-title">
                              <div className="cell-title__name">{c.title}</div>
                              <div className="cell-badges">
                                {c.sla_risk && c.sla_risk.level !== "none" && (
                                  <span
                                    className={`risk-badge risk-${c.sla_risk.level}`}
                                    title={c.sla_risk.reasons?.join(" · ")}
                                  >
                                    SLA {c.sla_risk.score}
                                  </span>
                                )}
                                {c.duplicate_count > 0 && (
                                  <span className="badge badge-info" title="Complaints merged into this one">
                                    🔗 {c.duplicate_count}
                                  </span>
                                )}
                                {c.duplicate_of && <span className="badge badge-muted">duplicate</span>}
                                {c.image_analysis?.verified === true && <span className="badge badge-ok">✓ Photo</span>}
                                {c.image_analysis?.verified === false && <span className="badge badge-warn">⚠ Mismatch</span>}
                                {c.image_analysis?.severity && (
                                  <span className={`badge ${
                                    c.image_analysis.severity === "High" ? "badge-danger"
                                    : c.image_analysis.severity === "Medium" ? "badge-warn"
                                    : "badge-muted"}`}>
                                    {c.image_analysis.severity}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td><span className={statusBadge(c.status)}>{c.status}</span></td>
                            <td>{c.assigned_to?.username || <span className="muted">Unassigned</span>}</td>
                            <td>{c.category}</td>
                            <td>
                              <span className={`sla ${overdue ? "sla--over" : ""}`} style={{ fontSize: "var(--fs-xs)" }}>
                                {tl?.total > 0
                                  ? `${tl.days}d ${tl.hours}h ${tl.minutes}m ${tl.seconds}s`
                                  : "Passed"}
                              </span>
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <button onClick={() => toggleComments(c._id)} className="btn btn-ghost btn-sm">💬</button>
                              <button onClick={() => findMerges(c)} className="btn btn-ghost btn-sm" style={{ marginLeft: "0.4rem" }}>
                                {mergeFor === c._id ? "Close" : "Merge"}
                              </button>
                            </td>
                          </tr>
                          {openComments[c._id] && (
                            <tr>
                              <td colSpan={7} style={{ background: "var(--surface-2)" }}>
                                <CommentSection complaintId={c._id} />
                              </td>
                            </tr>
                          )}
                          {mergeFor === c._id && (
                            <tr>
                              <td colSpan={7} style={{ background: "var(--surface-2)" }}>
                                <div className="merge-panel">
                                  <strong style={{ fontSize: "var(--fs-sm)" }}>
                                    Similar complaints — mark “{c.title}” as a duplicate of:
                                  </strong>
                                  {mergeLoading && <span className="muted">Searching…</span>}
                                  {!mergeLoading && mergeCands.length === 0 && (
                                    <span className="muted" style={{ fontSize: "var(--fs-sm)" }}>No similar complaints found.</span>
                                  )}
                                  {mergeCands.map((m) => (
                                    <div key={m.id} className="merge-cand">
                                      <span>
                                        <strong>{m.title}</strong>{" "}
                                        <span className="muted">
                                          ({m.status}
                                          {m.distance_m != null ? `, ~${m.distance_m} m` : ""}
                                          {m.score != null ? `, ${Math.round(m.score * 100)}% match` : ""})
                                        </span>
                                      </span>
                                      <button className="btn btn-sm btn-primary" onClick={() => doMerge(c._id, m.id)}>
                                        Merge into this
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeView === "users" && (
          <div className="u-rise" style={{ maxWidth: "40rem" }}>
            <div className="dash-header">
              <h1 className="dash-title">Add a person</h1>
            </div>
            <div className="card card-pad">
              <CreateUserForm onCreated={() => setActiveView("dashboard")} />
            </div>
          </div>
        )}

        {activeView === "staff-performance" && (
          <div className="u-rise">
            <div className="dash-header" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "1rem" }}>
              <div>
                <p className="eyebrow">People</p>
                <h1 className="dash-title">Team performance</h1>
                <p className="dash-sub">Ratings and feedback for your complaint-resolution team.</p>
              </div>
              <button onClick={generateReport} className="btn btn-ghost">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
                Download report (CSV)
              </button>
            </div>

            <div className="toolbar">
              <input
                className="input"
                placeholder="Search staff…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="select">
                <option value="name">Sort by name</option>
                <option value="rating-high">Best rated first</option>
                <option value="rating-low">Lowest rated first</option>
                <option value="total-ratings">Most ratings first</option>
              </select>
              <span className="info-pill">{filteredAndSortedStaff.length} members</span>
            </div>

            <div className="complaint-list">
              {filteredAndSortedStaff.map((staff) => (
                <div key={staff._id} className="card card-pad">
                  <div className="staff-row">
                    <div>
                      <h3 className="complaint-title">{staff.username}</h3>
                      <p className="muted" style={{ fontSize: "var(--fs-sm)" }}>{staff.email}</p>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginTop: "0.5rem" }}>
                        {renderStars(staff.averageRating)}
                        <strong>{staff.averageRating.toFixed(1)}</strong>
                        <span className="muted">({staff.totalRatings} ratings)</span>
                      </div>
                    </div>
                    <div className="rating-dist">
                      {[5, 4, 3, 2, 1].map((star) => (
                        <div key={star} className="rating-col">
                          <span>{star}★</span>
                          <div className="rating-bar">
                            {staff.totalRatings > 0 && (
                              <span style={{ width: (staff.distribution[star] / staff.totalRatings) * 100 + "%" }} />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <AdminChatbotWidget />
    </div>
  );
};

export default AdminDashboard;

// for SLA timer
function calculateTimeLeft(deadline) {
  if (!deadline) return { total: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };

  const now = new Date().getTime();
  const due = new Date(deadline).getTime();
  const diff = due - now;

  return {
    total: diff,
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}
