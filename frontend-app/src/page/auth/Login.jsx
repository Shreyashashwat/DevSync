import React, { useState } from "react";
import axiosInstance from "../../api/axiosInstance";
import { useNavigate, Link } from "react-router-dom";
import { syncFcmToken } from "../../Firebase/syncFcmToken";
import "./auth.css";

export default function Login() {
  const [formData, setFormData] = useState({ identifier: "", password: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPw, setShowPw] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) =>
    setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const res = await axiosInstance.post("/api/auth/login", formData);

      if (res.data.token) {
        localStorage.setItem("token", res.data.token);
        localStorage.setItem("user", JSON.stringify(res.data.user));
        const role = res.data.user.role;

        if (role === "admin") navigate("/dashboard/admin");
        else if (role === "staff") navigate("/dashboard/staff");
        else navigate("/dashboard/citizen");
      } else {
        setError("Login failed. No token received.");
      }
    } catch (err) {
      if (err.response?.status === 429) {
        const msg =
          err.response?.data?.message ||
          "Too many attempts. Please try again later.";
        setError(msg);
      } else {
        setError(err.response?.data?.msg || "Invalid credentials.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-wrap ds-container">
      <div className="auth-card panel u-rise">
        <div className="auth-head">
          <p className="eyebrow">Welcome back</p>
          <h1 className="auth-title">Sign in to Resolver</h1>
          <p className="muted auth-subtitle">
            Access your dashboard to file, track and resolve complaints.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="field">
            <label className="label" htmlFor="identifier">Email or username</label>
            <input
              id="identifier"
              type="text"
              name="identifier"
              className="input"
              placeholder="you@example.com"
              onChange={handleChange}
              required
              autoComplete="username"
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="password">Password</label>
            <div className="input-affix">
              <input
                id="password"
                type={showPw ? "text" : "password"}
                name="password"
                className="input"
                placeholder="Enter your password"
                onChange={handleChange}
                required
                minLength={6}
                autoComplete="current-password"
              />
              <button
                type="button"
                className="affix-btn"
                onClick={() => setShowPw((s) => !s)}
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                {showPw ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {error && (
            <div className="auth-error u-fade" role="alert">
              <span aria-hidden="true">⚠</span> {error}
            </div>
          )}

          <button type="submit" disabled={isLoading} className="btn btn-primary btn-block btn-lg">
            {isLoading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="auth-foot muted">
          Don’t have an account?{" "}
          <Link to="/register" className="auth-link">Create one</Link>
        </p>
      </div>
    </div>
  );
}
