"use client";

import React from "react";

interface MetricCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  valueColorClass?: string;
}

export default function MetricCard({
  label,
  value,
  subtitle,
  valueColorClass = "text-orange-400",
}: MetricCardProps) {
  return (
    <div className="glass-card p-5 rounded-xl flex flex-col justify-between">
      <div className="flex flex-col gap-1">
        <span className="text-xs text-gray-400 uppercase tracking-wide font-semibold">
          {label}
        </span>
        <span className={`text-2xl font-bold ${valueColorClass}`}>
          {value}
        </span>
      </div>
      {subtitle && (
        <span className="text-xs text-gray-500 mt-2">{subtitle}</span>
      )}
    </div>
  );
}
