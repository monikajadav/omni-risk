"use client";

import React from "react";
import { RiskAssessment } from "@/types/database";
import { MapPin, AlertCircle, CheckCircle2, TrendingUp, Info } from "lucide-react";
import { motion } from "framer-motion";

interface SupplierCardProps {
  risk_assessment: RiskAssessment;
}

export default function SupplierCard({ risk_assessment }: SupplierCardProps) {
  const {
    supplier_id,
    schedule_risk_category,
    political_risk_score,
    weather_risk_score,
    overall_score,
    agent_rationale,
    predicted_delay_days,
    country,
  } = risk_assessment;

  const score = overall_score || 0;
  
  // Risk Logic
  const isHighRisk = score > 60 || predicted_delay_days > 0;
  const isMedRisk = score > 30 && score <= 60;
  
  const riskColor = isHighRisk 
    ? "text-rose-500" 
    : isMedRisk 
      ? "text-amber-500" 
      : "text-emerald-500";
      
  const riskBg = isHighRisk 
    ? "bg-rose-50" 
    : isMedRisk 
      ? "bg-amber-50" 
      : "bg-emerald-50";

  const riskBorder = isHighRisk 
    ? "border-rose-100" 
    : isMedRisk 
      ? "border-amber-100" 
      : "border-emerald-100";

  const glowClass = isHighRisk ? "risk-glow-red" : !isHighRisk && score < 30 ? "risk-glow-green" : "";

  return (
    <motion.div 
      whileHover={{ y: -5, scale: 1.01 }}
      className={`glass-card rounded-[2rem] p-6 flex flex-col h-full transition-all group ${glowClass}`}
    >
      
      {/* Top Row: ID & Status */}
      <div className="flex justify-between items-start mb-6">
        <div className="space-y-1">
          <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
            {supplier_id}
          </h3>
          <div className="text-[10px] text-slate-400 flex items-center gap-1 font-bold uppercase tracking-widest">
            <MapPin size={10} className="text-slate-300" />
            {country || "Global Region"}
          </div>
        </div>
        
        <div className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${riskBg} ${riskColor} ${riskBorder} flex items-center gap-1.5 shadow-sm`}>
          {isHighRisk ? <AlertCircle size={10} /> : <CheckCircle2 size={10} />}
          {isHighRisk ? "Action Required" : "Stable"}
        </div>
      </div>

      {/* Main Metric: Overall Score */}
      <div className="relative mb-6">
        <div className="flex items-baseline gap-1">
          <span className={`text-5xl font-black tracking-tighter ${riskColor}`}>
            {score.toFixed(1)}
          </span>
          <span className="text-xs font-bold text-slate-300 uppercase tracking-tighter">/ 100 Index</span>
        </div>
        
        {predicted_delay_days > 0 && (
          <motion.div 
            initial={{ x: -10, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className="mt-2 flex items-center gap-2 text-rose-600 bg-rose-50/50 border border-rose-100 w-fit px-3 py-1 rounded-lg"
          >
            <TrendingUp size={12} />
            <span className="text-[10px] font-black uppercase tracking-wider">
              +{predicted_delay_days}D Predicted Latency
            </span>
          </motion.div>
        )}
      </div>
      
      {/* Rationale Block */}
      <div className="bg-slate-50/50 rounded-2xl p-4 border border-slate-100 mb-6 group-hover:bg-white transition-colors relative overflow-hidden">
        <div className="flex items-center gap-2 mb-2">
          <Info size={12} className="text-slate-400" />
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">AI Rationale</span>
        </div>
        <p className="text-xs text-slate-600 font-medium leading-relaxed line-clamp-3">
          {agent_rationale || "System synthesizing intelligence from geopolitical and logistics streams..."}
        </p>
      </div>

      {/* Risk Vectors */}
      <div className="mt-auto space-y-4">
        {[
          { label: "Geopolitical", value: political_risk_score, color: "bg-rose-500" },
          { label: "Climatic", value: weather_risk_score, color: "bg-indigo-500" }
        ].map((vector, i) => (
          <div key={i}>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.1em]">{vector.label}</span>
              <span className="text-[10px] font-black text-slate-700">{vector.value || 0}%</span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(vector.value || 0, 100)}%` }}
                transition={{ duration: 1, delay: 0.5 + (i * 0.2) }}
                className={`h-full ${vector.color} rounded-full`}
              />
            </div>
          </div>
        ))}
      </div>

    </motion.div>
  );
}
