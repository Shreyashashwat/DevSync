import React, { useState, useEffect } from "react";
import axiosInstance from "../../api/axiosInstance";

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
          placeholder="e.g. Streetlight not working on 5th Avenue"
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
      </div>

      <div className="field">
        <label className="label" htmlFor="address">Address <span className="muted">(optional)</span></label>
        <input
          id="address"
          type="text"
          name="address"
          value={formData.address}
          onChange={handleChange}
          placeholder="Street, area, landmark"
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
