// src/components/SearchFilter.jsx
import React from "react";

const SearchFilter = ({ search, setSearch, status, setStatus }) => {
  return (
    <div className="toolbar">
      <input
        type="text"
        placeholder="Search by title or category…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="input"
      />

      <select
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="select"
      >
        <option value="">All status</option>
        <option value="pending">Pending</option>
        <option value="in-progress">In progress</option>
        <option value="resolved">Resolved</option>
      </select>
    </div>
  );
};

export default SearchFilter;
