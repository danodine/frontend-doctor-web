// src/components/charts/StatCard.jsx
import React from "react";

export default function StatCard({ title, value, subtitle, icon, trend, trendValue, className = "" }) {
  return (
    <div className={`rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm ${className}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium mb-1" style={{ color: "#555" }}>
            {title}
          </p>
          <p className="text-2xl sm:text-3xl font-bold truncate" style={{ color: "#1C1C1E" }}>
            {value}
          </p>
          {subtitle && (
            <p className="text-xs mt-1" style={{ color: "#555" }}>
              {subtitle}
            </p>
          )}
          {trend && trendValue && (
            <div className="flex items-center gap-1 mt-2">
              <span
                className={`text-xs font-medium ${
                  trend === "up" ? "text-green-600" : trend === "down" ? "text-red-600" : "text-gray-600"
                }`}
              >
                {trend === "up" ? "↑" : trend === "down" ? "↓" : "→"} {trendValue}
              </span>
            </div>
          )}
        </div>
        {icon && (
          <div className="ml-4 flex-shrink-0">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: "rgba(112, 193, 227, 0.1)" }}
            >
              {icon}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
