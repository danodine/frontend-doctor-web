// src/components/charts/BarChart.jsx
import React from "react";
import { BarChart as RechartsBarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

export default function BarChart({ data, dataKey, xKey = "name", title, colors = ["#70C1E3"], legendLabel = null, hideLegend = false }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-sm" style={{ color: "#555" }}>
        No hay datos disponibles
      </div>
    );
  }

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      return (
        <div
          className="rounded-lg bg-white p-3 shadow-lg border"
          style={{ borderColor: "#E5E7EB" }}
        >
          {payload.map((entry, index) => (
            <p key={index} className="text-sm" style={{ color: entry.color }}>
              <span className="font-semibold">{entry.name || entry.dataKey}:</span> {entry.value} {legendLabel || "citas"}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <ResponsiveContainer width="100%" height={300}>
      <RechartsBarChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
        <XAxis
          dataKey={xKey}
          tick={{ fill: "#555", fontSize: 12 }}
          stroke="#CCCCCC"
        />
        <YAxis
          tick={{ fill: "#555", fontSize: 12 }}
          stroke="#CCCCCC"
        />
        <Tooltip content={<CustomTooltip />} />
        {!hideLegend && (
          <Legend
            formatter={(value) => (
              <span style={{ color: "#1C1C1E", fontSize: "12px" }}>
                {legendLabel || value}
              </span>
            )}
          />
        )}
        {Array.isArray(dataKey) ? (
          dataKey.map((key, index) => (
            <Bar
              key={key}
              dataKey={key}
              fill={colors[index % colors.length]}
              radius={[8, 8, 0, 0]}
            />
          ))
        ) : (
          <Bar
            dataKey={dataKey}
            fill={colors[0]}
            radius={[8, 8, 0, 0]}
          />
        )}
      </RechartsBarChart>
    </ResponsiveContainer>
  );
}
