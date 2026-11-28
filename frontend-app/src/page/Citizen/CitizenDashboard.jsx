import React, { useState, useEffect } from "react";

import axiosInstance from "../../api/axiosInstance";
import ComplaintForm from "./ComplaintForm";
import ComplaintLifecycle from "./ComplaintLifecycle";
import StatCard from "../../components/StatCard";
import { useNavigate } from "react-router-dom";
import "../../styles/dashboard.css";

export default function CitizenDashboard() {
  const [activeMenu, setActiveMenu] = useState("lifecycle");
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [stats, setStats] = useState(null);

  const navigate = useNavigate();

  useEffect(() => {
    const verifyUser = async () => {
      const token = localStorage.getItem("token");
      if (!token) return navigate("/login");

      try {
        const res = await axiosInstance.get("/api/dashboard/citizen");
        setUsername(res.data.msg.replace("Welcome citizen ", ""));
        const statsRes = await axiosInstance.get("/api/users/dashboard/stats");
        setStats(statsRes.data);
        setLoading(false);
      } catch {
        navigate("/login");
      }
    };

    verifyUser();
  }, [navigate]);

  if (loading) return <p className="state-center">Checking authorization…</p>;

  return (
    <div className="dash">
      {/* SIDEBAR */}
      <aside className="dash-side">
        <p className="dash-side__brand">Citizen portal</p>
        <nav className="dash-nav">
          <button
            className={`nav-item ${activeMenu === "lifecycle" ? "is-active" : ""}`}
            onClick={() => setActiveMenu("lifecycle")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
            My complaints
          </button>
          <button
            className={`nav-item ${activeMenu === "complaint-form" ? "is-active" : ""}`}
            onClick={() => setActiveMenu("complaint-form")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
            Submit complaint
          </button>
        </nav>
      </aside>

      {/* MAIN */}
      <main className="dash-main">
        {activeMenu === "complaint-form" && (
          <div className="u-rise">
            <div className="dash-header">
              <p className="eyebrow">New request</p>
              <h1 className="dash-title">Submit a complaint</h1>
              <p className="dash-sub">Describe the issue and we’ll route it to the right department.</p>
            </div>
            <div className="card card-pad" style={{ maxWidth: "40rem" }}>
              <ComplaintForm />
            </div>
          </div>
        )}

        {activeMenu === "lifecycle" && (
          <div className="u-rise">
            <div className="dash-header">
              <p className="eyebrow">Overview</p>
              <h1 className="dash-title">
                Welcome back{username ? `, ${username}` : ""}
              </h1>
              <p className="dash-sub">Track the status of every complaint you’ve filed.</p>
            </div>

            {stats && (
              <section>
                <div className="section-head">
                  <h2 className="section-title">Complaint analytics</h2>
                </div>
                <div className="stat-grid">
                  <StatCard label="Total complaints" value={stats.total} color="var(--brand)" />
                  <StatCard label="Open" value={stats.open} color="var(--warn)" />
                  <StatCard label="In progress" value={stats.inprogress} color="var(--info)" />
                  <StatCard label="Resolved" value={stats.resolved} color="var(--ok)" />
                  <StatCard label="Last status" value={stats.lastComplaintStatus || "N/A"} color="var(--accent)" />
                </div>
              </section>
            )}

            <section>
              <div className="section-head">
                <h2 className="section-title">Your complaints</h2>
              </div>
              <ComplaintLifecycle />
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
