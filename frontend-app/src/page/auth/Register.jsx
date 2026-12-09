import React, { useState } from "react";
import axiosInstance from "../../api/axiosInstance";
import { useNavigate, Link } from "react-router-dom";
import "./auth.css";

export default function Register() {
  const [formData, setFormData] = useState({
    username: "",
    email: "",
    password: "",
    role: "citizen",
    tenantCode: "",
  });

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPw, setShowPw] = useState(false);

  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (formData.password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await axiosInstance.post("/api/auth/register", formData);

      if (res.data.token) {
        localStorage.setItem("token", res.data.token);
        localStorage.setItem("user", JSON.stringify(res.data.user));
      }

      navigate("/login");
    } catch (err) {
      setError(err.response?.data?.msg || "Registration failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-wrap ds-container">
      <div className="auth-card auth-card--wide panel u-rise">
        <div className="auth-head">
          <p className="eyebrow">Get started</p>
          <h1 className="auth-title">Create your account</h1>
          <p className="muted auth-subtitle">
            Join your organization on Resolver to raise and track workplace complaints.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-grid">
            <div className="field">
              <label className="label" htmlFor="username">Username</label>
              <input
                id="username"
                type="text"
                name="username"
                className="input"
                placeholder="janedoe"
                onChange={handleChange}
                required
                autoComplete="username"
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="tenantCode">Organization code</label>
              <input
                id="tenantCode"
                type="text"
                name="tenantCode"
                className="input"
                style={{ textTransform: "uppercase" }}
                placeholder="Your company code, e.g. ACME"
                onChange={handleChange}
                required
              />
            </div>

            <div className="field col-span">
              <label className="label" htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                name="email"
                className="input"
                placeholder="you@example.com"
                onChange={handleChange}
                required
                autoComplete="email"
              />
            </div>

            <div className="field col-span">
              <label className="label" htmlFor="password">Password</label>
              <div className="input-affix">
                <input
                  id="password"
                  type={showPw ? "text" : "password"}
                  name="password"
                  className="input"
                  placeholder="At least 6 characters"
                  onChange={handleChange}
                  required
                  minLength={6}
                  autoComplete="new-password"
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
          </div>

          {error && (
            <div className="auth-error u-fade" role="alert">
              <span aria-hidden="true">⚠</span> {error}
            </div>
          )}

          <button className="btn btn-primary btn-block btn-lg" disabled={isLoading}>
            {isLoading ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p className="auth-foot muted">
          Already have an account?{" "}
          <Link to="/login" className="auth-link">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
