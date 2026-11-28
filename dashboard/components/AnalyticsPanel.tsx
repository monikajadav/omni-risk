"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from "recharts";
import { RiskAssessment } from "@/types/database";

interface AnalyticsPanelProps {
  data: RiskAssessment[];
}

export default function AnalyticsPanel({ data }: AnalyticsPanelProps) {
  const chartData = [...data]
    .sort((a, b) => b.overall_score - a.overall_score)
    .slice(0, 6)
    .map((item) => ({
      name: item.supplier_id.substring(0, 8).toUpperCase(),
      Overall: item.overall_score,
      Political: item.political_risk_score,
      Weather: item.weather_risk_score,
    }));

  if (chartData.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400 font-black uppercase tracking-widest">
        Buffer empty. Standby for sync.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={chartData}
        margin={{ top: 20, right: 0, left: -25, bottom: 0 }}
        barGap={4}
      >
        <CartesianGrid strokeDasharray="4 4" stroke="#f1f5f9" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fill: "#94a3b8", fontSize: 10, fontWeight: 800 }}
          axisLine={false}
          tickLine={false}
          dy={10}
        />
        <YAxis
          tick={{ fill: "#94a3b8", fontSize: 10, fontWeight: 800 }}
          axisLine={false}
          tickLine={false}
          domain={[0, 100]}
        />
        <Tooltip
          cursor={{ fill: "#f8fafc" }}
          contentStyle={{
            backgroundColor: "#ffffff",
            borderColor: "#e2e8f0",
            borderRadius: "16px",
            color: "#0f172a",
            boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.05)",
            fontSize: "10px",
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            border: "1px solid rgba(226, 232, 240, 0.8)"
          }}
        />
        <Legend 
          iconType="circle"
          verticalAlign="top"
          align="right"
          wrapperStyle={{ fontSize: '10px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.1em', paddingBottom: '20px' }}
        />
        <Bar dataKey="Overall" fill="#2563eb" radius={[6, 6, 0, 0]} barSize={8} />
        <Bar dataKey="Political" fill="#f43f5e" radius={[6, 6, 0, 0]} barSize={8} />
        <Bar dataKey="Weather" fill="#818cf8" radius={[6, 6, 0, 0]} barSize={8} />
      </BarChart>
    </ResponsiveContainer>
  );
}
