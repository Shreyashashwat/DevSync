import React from "react";

/**
 * Compact KPI tile. `color` tints the left accent + value for quick scanning,
 * falling back to the brand token so it stays cohesive in light & dark.
 */
const StatCard = ({ label, value, color }) => {
  return (
    <div className="stat" style={color ? { "--stat-accent": color } : undefined}>
      <div className="stat-label">{label}</div>
      <div className="stat-value" style={color ? { color } : undefined}>
        {value ?? 0}
      </div>
    </div>
  );
};

export default StatCard;
