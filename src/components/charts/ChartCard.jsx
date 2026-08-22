// src/components/charts/ChartCard.jsx
import React from "react";

export default function ChartCard({ title, subtitle, children, className = "" }) {
  return (
    <div className={`rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm ${className}`}>
      <div className="mb-4">
        <h3 className="text-lg font-semibold" style={{ color: "#1C1C1E" }}>
          {title}
        </h3>
        {subtitle && (
          <p className="text-sm mt-1" style={{ color: "#555" }}>
            {subtitle}
          </p>
        )}
      </div>
      <div className="w-full">{children}</div>
    </div>
  );
}
