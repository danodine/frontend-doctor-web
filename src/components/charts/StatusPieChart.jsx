// src/components/charts/StatusPieChart.jsx
import React from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts";

const COLORS = {
  pending: "#70C1E3",
  confirmed: "#70C1E3",
  inProgress: "#F59E0B",
  completed: "#34B233",
  cancelled: "#991b1b",
  noShow: "#EA580C",
};

const LABELS = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  inProgress: "En progreso",
  completed: "Completada",
  cancelled: "Cancelada",
  noShow: "No asistió",
};

export default function StatusPieChart({ data, title }) {
  if (!data || Object.keys(data).length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-sm" style={{ color: "#555" }}>
        No hay datos disponibles
      </div>
    );
  }

  const chartData = Object.entries(data)
    .filter(([key, value]) => {
      const numValue = typeof value === 'number' ? value : parseInt(value, 10);
      return numValue > 0 && LABELS[key];
    })
    .map(([key, value]) => {
      const numValue = typeof value === 'number' ? value : parseInt(value, 10);
      return {
        name: LABELS[key],
        value: numValue,
        color: COLORS[key] || "#70C1E3",
      };
    });

  if (chartData.length === 0) {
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
          <p className="font-semibold" style={{ color: "#1C1C1E" }}>
            {payload[0].name}
          </p>
          <p className="text-sm" style={{ color: "#555" }}>
            {payload[0].value} citas
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <ResponsiveContainer width="100%" height={300}>
      <PieChart>
        <Pie
          data={chartData}
          cx="50%"
          cy="50%"
          labelLine={false}
          label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
          outerRadius={80}
          fill="#8884d8"
          dataKey="value"
        >
          {chartData.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
        <Legend
          verticalAlign="bottom"
          height={36}
          formatter={(value) => <span style={{ color: "#1C1C1E", fontSize: "12px" }}>{value}</span>}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}
