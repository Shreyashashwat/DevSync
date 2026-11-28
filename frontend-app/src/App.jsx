import "@smastrom/react-rating/style.css";

import React, { useEffect, useContext } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Link,
  useNavigate,
} from "react-router-dom";

import Register from "./page/auth/Register.jsx";
import Login from "./page/auth/Login.jsx";
import HomePage from "./page/HomePage.jsx";
import ComplaintForm from "./page/Citizen/ComplaintForm.jsx";
import AdminDashboard from "./page/Admin/AdminDashboard.jsx";
import StaffDashboard from "./page/Staff/StaffDashboard.jsx";
import CitizenDashboard from "./page/Citizen/CitizenDashboard.jsx";
// import StaffPerformance from "./page/Admin/StaffPerformance.jsx";
import ProtectedRoute from "./routes/protectedRoute.jsx";

//Notification
// import Messaging from "./Firebase/Messaging.jsx";
import { onMessage } from "firebase/messaging";
import { messaging } from "./Firebase/firebase";

// Auth context
import AuthProvider, { UserContext } from "./context/AuthContext.jsx";
import { ThemeToggle } from "./context/ThemeContext.jsx";

/* ===============================
   🔔 Notification Handler
================================ */
function NotificationHandler() {
  const { user } = useContext(UserContext);

  useEffect(() => {
    if (!user?.id) return;

    console.log("✅ NotificationHandler ACTIVE");

    // foreground messages
    const unsubscribe = onMessage(messaging, (payload) => {
      console.log("🔔 Foreground notification:", payload);
      if (payload.notification) {
        new Notification(payload.notification.title, {
          body: payload.notification.body,
        });
      }
    });

    return () => unsubscribe();
  }, [user]);

  return null;
}

export function AuthButtons() {
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  const handleLogout = () => {
    localStorage.clear();
    navigate("/login");
  };

  return (
    <div className="flex gap-2 sm:gap-3 items-center">
      {!token ? (
        <>
          <Link to="/register" className="btn btn-ghost btn-sm">
            Register
          </Link>
          <Link to="/login" className="btn btn-primary btn-sm">
            Login
          </Link>
        </>
      ) : (
        <button onClick={handleLogout} className="btn btn-ghost btn-sm">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
          Logout
        </button>
      )}
      <ThemeToggle />
    </div>
  );
}

function Navbar() {
  return (
    <nav className="glass-nav fixed top-0 inset-x-0 h-16 md:h-18 z-[999]">
      <div className="ds-container h-full flex items-center justify-between">
        {/* Brand */}
        <Link to="/" className="brand" aria-label="Resolver home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </span>
          <span className="brand-word">Resolve<b>r</b></span>
        </Link>

        <AuthButtons />
      </div>
    </nav>
  );
}

export default function App() {
  // ✅ SERVICE WORKER REGISTRATION (ONCE)
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/firebase-messaging-sw.js")
        .then((reg) => {
          console.log("✅ Service Worker registered:", reg.scope);
        })
        .catch((err) => {
          console.error("❌ Service Worker failed:", err);
        });
    }
  }, []);

  return (
    <Router>
      <AuthProvider>
        <Navbar />
        <NotificationHandler />

        <div className="pt-16 md:pt-18">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/register" element={<Register />} />
            <Route path="/login" element={<Login />} />

            <Route
              path="/dashboard/citizen"
              element={
                <ProtectedRoute allowedRoles={["citizen"]}>
                  <CitizenDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/dashboard/admin"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/staff"
              element={
                <ProtectedRoute allowedRoles={["staff", "officer"]}>
                  <StaffDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/admin/staff-performance"
              element={
                <ProtectedRoute allowedRoles={["admin"]}></ProtectedRoute>
              }
            />

            <Route
              path="/complaint/new"
              element={
                <ProtectedRoute allowedRoles={["citizen"]}>
                  <ComplaintForm />
                </ProtectedRoute>
              }
            />

            <Route
              path="*"
              element={
                <div className="ds-container" style={{ padding: "6rem 0", textAlign: "center" }}>
                  <p className="eyebrow">Error 404</p>
                  <h1 style={{ fontSize: "var(--fs-3xl)", marginTop: ".5rem" }}>Page not found</h1>
                  <p className="muted" style={{ marginTop: ".5rem" }}>
                    The page you’re looking for doesn’t exist.
                  </p>
                  <Link to="/" className="btn btn-primary" style={{ marginTop: "1.5rem" }}>
                    Back to home
                  </Link>
                </div>
              }
            />
          </Routes>
        </div>
      </AuthProvider>
    </Router>
  );
}
