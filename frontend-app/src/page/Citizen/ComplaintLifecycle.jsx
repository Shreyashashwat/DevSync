// src/page/Citizen/ComplaintLifecycle.jsx
import React, { useEffect, useState } from "react";
import axiosInstance from "../../api/axiosInstance";
import { Rating, Star } from "@smastrom/react-rating";
import "@smastrom/react-rating/style.css";

import CommentSection from "./CommentSection";

const starStyles = {
  itemShapes: Star,
  activeFillColor: "#f5a524",
  inactiveFillColor: "var(--surface-3)",
};

function statusClass(status) {
  const s = (status || "").toUpperCase();
  if (s === "RESOLVED") return "badge badge-ok";
  if (s === "OPEN") return "badge badge-warn";
  return "badge badge-info";
}

export default function ComplaintLifecycle() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editComplaint, setEditComplaint] = useState(null);
  const [editImagePreview, setEditImagePreview] = useState(null);
  const [editImageFile, setEditImageFile] = useState(null);

  const [timeLefts, setTimeLefts] = useState({});
  const [ratings, setRatings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("complaintRatings")) || {};
    } catch {
      return {};
    }
  });

  const [openComments, setOpenComments] = useState({});

  const toggleComments = (complaintId) => {
    setOpenComments((prev) => ({ ...prev, [complaintId]: !prev[complaintId] }));
  };

  /* ---------------- FETCH COMPLAINTS ---------------- */
  const fetchComplaints = async () => {
    setLoading(true);
    setError("");

    const token = localStorage.getItem("token");
    if (!token) {
      setError("You must be logged in to view complaints.");
      setLoading(false);
      return;
    }

    try {
      const res = await axiosInstance.get("/api/complaints", {
        headers: { "x-auth-token": token },
      });

      const data = Array.isArray(res.data) ? res.data : [];
      setComplaints(data);

      const timers = {};
      data.forEach((c) => {
        timers[c._id] = calculateTimeLeft(c.deadline);
      });
      setTimeLefts(timers);

      const backendRatings = {};
      data.forEach((c) => {
        const myRatingObj = c.assigned_to?.ratings?.find(
          (r) => r.rater === localStorage.getItem("userId")
        );
        if (myRatingObj) backendRatings[c._id] = myRatingObj.rating;
      });

      const stored = (() => {
        try {
          return JSON.parse(localStorage.getItem("complaintRatings") || "{}");
        } catch {
          return {};
        }
      })();

      const merged = { ...stored, ...backendRatings };
      setRatings(merged);
      localStorage.setItem("complaintRatings", JSON.stringify(merged));
    } catch (err) {
      setError(err.response?.data?.message || "Failed to fetch complaints");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, []);

  /* ---------------- SLA COUNTDOWN ---------------- */
  useEffect(() => {
    const interval = setInterval(() => {
      const updated = {};
      complaints.forEach((c) => {
        updated[c._id] = calculateTimeLeft(c.deadline);
      });
      setTimeLefts(updated);
    }, 1000);

    return () => clearInterval(interval);
  }, [complaints]);

  /* ---------------- CRUD ---------------- */
  const handleDelete = async (id) => {
    if (!window.confirm("Delete this complaint?")) return;
    await axiosInstance.delete(`/api/complaints/${id}`);
    setComplaints((prev) => prev.filter((c) => c._id !== id));
  };

  const saveEdit = async () => {
    const formData = new FormData();
    formData.append("title", editComplaint.title);
    formData.append("description", editComplaint.description);
    formData.append("category", editComplaint.category);
    formData.append("priority", editComplaint.priority);

    if (editImageFile) formData.append("photo", editImageFile);

    const res = await axiosInstance.patch(
      `/api/complaints/${editComplaint._id}`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    );

    setComplaints((prev) =>
      prev.map((c) => (c._id === res.data.complaint._id ? res.data.complaint : c))
    );

    setEditComplaint(null);
    setEditImageFile(null);
    setEditImagePreview(null);
  };

  /* ---------------- RATINGS ---------------- */
  const handleRatingChange = (complaintId, newRating) => {
    setRatings((prev) => {
      const updated = { ...prev, [complaintId]: newRating };
      localStorage.setItem("complaintRatings", JSON.stringify(updated));
      return updated;
    });
  };

  const submitRating = async (complaintId, ratingValue) => {
    const token = localStorage.getItem("token");
    if (!token) return;

    const complaint = complaints.find((c) => c._id === complaintId);
    if (!complaint?.assigned_to?._id) return;

    await axiosInstance.post(
      `/api/users/${complaint.assigned_to._id}/rate`,
      { rating: ratingValue },
      { headers: { "x-auth-token": token } }
    );
  };

  /* ---------------- UI ---------------- */
  if (loading) return <p className="state-center">Loading complaints…</p>;

  if (error)
    return (
      <div className="empty-state">
        <p className="empty-state__title">Couldn’t load complaints</p>
        <p className="empty-state__desc">{error}</p>
        <button onClick={fetchComplaints} className="btn btn-ghost" style={{ marginTop: "1rem" }}>
          Retry
        </button>
      </div>
    );

  if (!complaints.length)
    return (
      <div className="empty-state">
        <p className="empty-state__title">No complaints yet</p>
        <p className="empty-state__desc">Complaints you file will appear here with live status.</p>
      </div>
    );

  return (
    <div className="complaint-list">
      {complaints.map((c) => {
        const timeLeft = timeLefts[c._id];
        const isOverdue = timeLeft?.total <= 0;

        return (
          <div key={c._id} className="complaint-card">
            <div className="complaint-top">
              <span className={statusClass(c.status)}>{c.status}</span>
              <button onClick={() => toggleComments(c._id)} className="btn btn-ghost btn-sm">
                {openComments[c._id] ? "Close" : "Comments"}
              </button>
            </div>

            <h3 className="complaint-title">{c.title}</h3>
            <p className="complaint-desc">{c.description}</p>

            <div className="complaint-meta">
              {timeLeft && (
                <span className={`sla ${isOverdue ? "sla--over" : ""}`}>
                  {isOverdue ? (
                    <>⚠ Deadline passed</>
                  ) : (
                    <>⏱ {timeLeft.days}d {timeLeft.hours}h {timeLeft.minutes}m {timeLeft.seconds}s</>
                  )}
                </span>
              )}

              {c.status === "RESOLVED" && (
                <Rating
                  style={{ maxWidth: 120 }}
                  value={ratings[c._id] || 0}
                  onChange={(r) => {
                    submitRating(c._id, r);
                    handleRatingChange(c._id, r);
                  }}
                  itemStyles={starStyles}
                />
              )}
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
  );
}

/* ---------------- UTIL ---------------- */
function calculateTimeLeft(deadline) {
  if (!deadline) return { total: 0 };
  const diff = new Date(deadline) - Date.now();
  return {
    total: diff,
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff / 3600000) % 24),
    minutes: Math.floor((diff / 60000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}
