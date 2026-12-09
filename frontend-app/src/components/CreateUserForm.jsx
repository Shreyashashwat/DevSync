import { useState } from "react";
import axiosInstance from "../api/axiosInstance";

const CreateUserForm = ({ onCreated }) => {
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    role: "staff",
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await axiosInstance.post("/api/users", form);
      alert("User created successfully");
      onCreated && onCreated();
      setForm({ username: "", email: "", password: "", role: "staff" });
    } catch (err) {
      alert(err.response?.data?.msg || "Could not create user");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="form-grid">
      <div>
        <h3 style={{ fontSize: "var(--fs-lg)", fontWeight: 700 }}>Add a person</h3>
        <p className="muted" style={{ fontSize: "var(--fs-sm)", marginTop: "0.2rem" }}>
          Add an employee or a complaint-resolution team member to your organization.
        </p>
      </div>

      <div className="form-row">
        <div className="field">
          <label className="label" htmlFor="cu-username">Username</label>
          <input
            id="cu-username"
            required
            placeholder="john_doe"
            className="input"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="cu-role">Role</label>
          <select
            id="cu-role"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            className="select"
          >
            <option value="staff">Resolution team member</option>
            <option value="citizen">Employee</option>
          </select>
        </div>
      </div>

      <div className="field">
        <label className="label" htmlFor="cu-email">Email</label>
        <input
          id="cu-email"
          type="email"
          required
          placeholder="user@company.com"
          className="input"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
      </div>

      <div className="field">
        <label className="label" htmlFor="cu-password">Password</label>
        <input
          id="cu-password"
          type="password"
          required
          minLength={6}
          placeholder="At least 6 characters"
          className="input"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
      </div>

      <button className="btn btn-primary btn-block" disabled={submitting}>
        {submitting ? "Creating…" : "Create user"}
      </button>
    </form>
  );
};

export default CreateUserForm;
