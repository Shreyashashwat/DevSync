import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";

function dupStatusClass(status) {
  const s = (status || "").toUpperCase();
  if (s === "RESOLVED") return "badge badge-ok";
  if (s === "CLOSED") return "badge badge-muted";
  if (s === "OPEN") return "badge badge-warn";
  return "badge badge-info";
}

const ComplaintForm = () => {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    address: "",
    latitude: null,
    longitude: null,
    photo: null,
  });
  const [aiPreview, setAiPreview] = useState(null);
  const [preview, setPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Duplicate detection
  const [similar, setSimilar] = useState([]);
  const [checkingDup, setCheckingDup] = useState(false);

  useEffect(() => {
    if (!navigator.geolocation) {
      alert("Geolocation not supported");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setFormData((prev) => ({ ...prev, latitude, longitude }));
      },
      () => alert("Please enable location access.")
    );
  }, []);

  // Debounced "is this a duplicate?" check as the user types.
  useEffect(() => {
    const t = formData.title.trim();
    const d = formData.description.trim();
    if (t.length < 4 || d.length < 10) {
      setSimilar([]);
      setCheckingDup(false);
      return;
    }

    setCheckingDup(true);
    const handle = setTimeout(async () => {
      try {
        const res = await axiosInstance.post("/api/complaints/check-duplicates", {
          title: t,
          description: d,
          latitude: formData.latitude,
          longitude: formData.longitude,
        });
        setSimilar(res.data?.matches || []);
      } catch {
        setSimilar([]);
      } finally {
        setCheckingDup(false);
      }
    }, 800);

    return () => clearTimeout(handle);
  }, [formData.title, formData.description, formData.latitude, formData.longitude]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setFormData({ ...formData, photo: file });
    setPreview(URL.createObjectURL(file));
  };

  const refreshLocation = () => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setFormData((prev) => ({ ...prev, latitude, longitude }));
        alert("Location updated!");
      },
      () => alert("Unable to refresh location")
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.latitude || !formData.longitude) {
      alert("Location needed");
      return;
    }

    const data = new FormData();
    Object.keys(formData).forEach((key) => {
      if (formData[key]) data.append(key, formData[key]);
    });

    try {
      setSubmitting(true);
      const token = localStorage.getItem("token");

      const res = await axiosInstance.post("/api/complaints", data, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const complaint = res.data.complaint || res.data;

      if (complaint?.category && complaint?.priority) {
        setAiPreview({ category: complaint.category, priority: complaint.priority });
        alert(
          `Complaint submitted successfully!\n\nDetected Category: ${complaint.category}\nDetected Priority: ${complaint.priority}`
        );
      } else {
        alert("Complaint submitted successfully!");
      }

      setFormData({
        title: "",
        description: "",
        address: "",
        latitude: formData.latitude,
        longitude: formData.longitude,
        photo: null,
      });
      setPreview(null);
      setSimilar([]);
    } catch (err) {
      alert("Error: " + (err.response?.data?.message || err.message));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="form-grid">
      <div className="field">
        <label className="label" htmlFor="title">Title</label>
        <input
          id="title"
          type="text"
          name="title"
          value={formData.title}
          onChange={handleChange}
          placeholder="e.g. Broken AC in Meeting Room 3"
          required
          className="input"
        />
      </div>

      <div className="field">
        <label className="label" htmlFor="description">Description</label>
        <textarea
          id="description"
          name="description"
          value={formData.description}
          onChange={handleChange}
          rows="5"
          required
          placeholder="Describe the problem, when it started, and any details that help."
          className="textarea"
        />
        {checkingDup && <span className="muted" style={{ fontSize: "var(--fs-xs)" }}>Checking for similar reports…</span>}
      </div>

      {/* Duplicate / similar warning */}
      {similar.length > 0 && (
        <div className="dup-banner u-fade" role="status">
          <div className="dup-banner__head">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></svg>
            <strong>{similar.length} similar {similar.length === 1 ? "report" : "reports"} nearby</strong>
          </div>
          <p className="muted" style={{ fontSize: "var(--fs-sm)", margin: "0.25rem 0 0.6rem" }}>
            This issue may already have been reported. Check below before submitting a duplicate — you can still continue if it’s a different issue.
          </p>
          <ul className="dup-list">
            {similar.map((m) => (
              <li key={m.id} className="dup-item">
                <span className="dup-item__title">{m.title}</span>
                <span className="dup-item__meta">
                  <span className={dupStatusClass(m.status)}>{m.status}</span>
                  {m.distance_m != null && <span className="muted">~{m.distance_m} m away</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="field">
        <label className="label" htmlFor="address">Location <span className="muted">(optional)</span></label>
        <input
          id="address"
          type="text"
          name="address"
          value={formData.address}
          onChange={handleChange}
          placeholder="Floor, room, or area — e.g. 2nd floor, Room 204"
          className="input"
        />
      </div>

      <div className="field">
        <label className="label" htmlFor="photo">Photo <span className="muted">(optional)</span></label>
        <label className="file-drop" htmlFor="photo">
          {preview ? "Change photo" : "Click to upload an image"}
          <input id="photo" type="file" accept="image/*" onChange={handlePhotoChange} hidden />
        </label>
        {preview && <img src={preview} alt="Preview" className="file-preview" />}
      </div>

      <div className="form-row" style={{ alignItems: "center" }}>
        {formData.latitude ? (
          <span className="info-pill">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
            {formData.latitude.toFixed(5)}, {formData.longitude.toFixed(5)}
          </span>
        ) : (
          <span className="info-pill muted">Locating…</span>
        )}
        <button type="button" onClick={refreshLocation} className="btn btn-ghost btn-sm">
          Update location
        </button>
      </div>

      {aiPreview && (
        <div className="ai-chip-row">
          <span className="badge badge-info">Category: {aiPreview.category}</span>
          <span className="badge badge-warn">Priority: {aiPreview.priority}</span>
        </div>
      )}

      <button type="submit" disabled={submitting} className="btn btn-primary btn-lg btn-block">
        {submitting ? "Submitting…" : "Submit complaint"}
      </button>
    </form>
  );
};

export default ComplaintForm;
