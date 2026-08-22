// src/components/charts/ProgressBar.jsx
import React from "react";

export default function ProgressBar({ label, value, max = 100, color = "#70C1E3", showValue = true }) {
  const percentage = Math.min((value / max) * 100, 100);

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium" style={{ color: "#1C1C1E" }}>
          {label}
        </span>
        {showValue && (
          <span className="text-sm font-semibold" style={{ color: "#555" }}>
            {typeof value === "number" ? value.toFixed(1) : value}%
          </span>
        )}
      </div>
      <div className="w-full h-3 rounded-full overflow-hidden" style={{ backgroundColor: "rgba(0, 0, 0, 0.05)" }}>
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{
            width: `${percentage}%`,
            backgroundColor: color,
          }}
        />
      </div>
    </div>
  );
}
