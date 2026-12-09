import { useState } from "react";
import axiosInstance from "../api/axiosInstance";

function BulkUserUpload() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);

  const upload = async () => {
    if (!file) return alert("Please select a CSV file");

    const form = new FormData();
    form.append("file", file);

    try {
      setLoading(true);
      const res = await axiosInstance.post("/api/users/bulk-upload", form);
      alert(`Uploaded!\nCreated: ${res.data.createdCount}\nSkipped: ${res.data.skippedCount}`);
    } catch (err) {
      alert(err.response?.data?.msg || "Upload failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="form-grid">
      <div>
        <h3 style={{ fontSize: "var(--fs-lg)", fontWeight: 700 }}>Bulk user upload</h3>
        <p className="muted" style={{ fontSize: "var(--fs-sm)", marginTop: "0.2rem" }}>
          Import multiple users at once from a CSV file.
        </p>
      </div>

      <label className="file-drop" htmlFor="bulk-csv">
        {file ? file.name : "Click to choose a .csv file"}
        <input
          id="bulk-csv"
          type="file"
          accept=".csv"
          onChange={(e) => setFile(e.target.files[0])}
          hidden
        />
      </label>

      <button onClick={upload} disabled={loading} className="btn btn-primary btn-block">
        {loading ? "Uploading…" : "Upload CSV"}
      </button>
    </div>
  );
}

export default BulkUserUpload;
