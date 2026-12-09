import React from "react";
import { Link } from "react-router-dom";
import "./HomePage.css";

const FEATURES = [
  {
    title: "Raise in minutes",
    desc: "Report a workplace issue with details and photos, and track it end to end.",
    icon: (
      <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    ),
  },
  {
    title: "Real-time status",
    desc: "Transparent lifecycle from raised to resolved, with live updates.",
    icon: <path d="M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0zM12 7v5l3 2" />,
  },
  {
    title: "Smart routing",
    desc: "Complaints are categorized and routed to the right team automatically.",
    icon: <path d="M4 7h16M4 12h10M4 17h7" />,
  },
];

export default function HomePage() {
  return (
    <div className="home">
      <section className="home-hero ds-container">
        <div className="home-hero__text">
          <p className="eyebrow u-fade">Workplace complaint management</p>
          <h1 className="home-title u-rise">
            Raise workplace issues. <span className="text-gradient">Get them resolved.</span>
          </h1>
          <p className="home-sub u-rise u-rise-2">
            Resolver connects employees, managers and the complaint-resolution team on one
            platform — so every complaint is tracked, assigned and closed with accountability.
          </p>
          <div className="home-cta u-rise u-rise-3">
            <Link to="/login" className="btn btn-primary btn-lg">Login</Link>
            <Link to="/register" className="btn btn-ghost btn-lg">Create account</Link>
          </div>
        </div>

        <div className="home-features">
          {FEATURES.map((f, i) => (
            <article key={f.title} className={`card card-pad card-hover home-feature u-rise u-rise-${i + 2}`}>
              <span className="home-feature__icon" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {f.icon}
                </svg>
              </span>
              <h3 className="home-feature__title">{f.title}</h3>
              <p className="home-feature__desc muted">{f.desc}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
