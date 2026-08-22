// src/components/charts/PaymentMethodPieChart.jsx
import React from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts";

const COLORS = {
  card: "#2563eb",
  cash: "#34B233",
  transfer: "#7c3aed",
  other: "#64748b",
};

const DEFAULT_LABELS = {
  card: "Tarjeta",
  cash: "Efectivo",
  transfer: "Transferencia",
  other: "Otro",
};

export default function PaymentMethodPieChart({ data, labels = {}, emptyMessage = "No hay datos de pago disponibles" }) {
  const lab = { ...DEFAULT_LABELS, ...labels };
  if (!data || typeof data !== "object") {
    return (
      <div className="flex items-center justify-center h-64 text-sm" style={{ color: "#555" }}>
        {emptyMessage}
      </div>
    );
  }

  const chartData = ["card", "cash", "transfer", "other"]
    .filter((key) => (Number(data[key]) || 0) > 0)
    .map((key) => ({
      name: lab[key] || key,
      value: Number(data[key]) || 0,
      color: COLORS[key] || COLORS.other,
    }));

  if (chartData.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-sm" style={{ color: "#555" }}>
        {emptyMessage}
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
            {payload[0].value} pagos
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
