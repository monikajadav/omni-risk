"use client";

import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { RiskAssessment } from "@/types/database";
import UploadZone from "@/../components/UploadZone";
import SupplierCard from "@/../components/SupplierCard";
import AnalyticsPanel from "@/../components/AnalyticsPanel";
import { RefreshCw, Shield, Zap, Globe, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.3
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 100 } }
};

export default function HomePage() {
  const [riskAssessments, setRiskAssessments] = useState<RiskAssessment[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<string>("");

  const fetchRiskAssessments = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from("risk_assessments")
        .select("*")
        .order("id", { ascending: false });

      if (fetchError) throw fetchError;
      setRiskAssessments(data ?? []);
    } catch (err: any) {
      console.error("Fetch error:", err);
      setError("Failed to load supplier data.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setCurrentTime(new Date().toLocaleTimeString());
    const intervalId = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString());
    }, 1000);

    fetchRiskAssessments();

    const channel = supabase
      .channel('public:risk_assessments')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'risk_assessments' },
        () => {
          fetchRiskAssessments();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      clearInterval(intervalId);
    };
  }, [fetchRiskAssessments]);

  const handleUploadComplete = useCallback(() => {
    fetchRiskAssessments();
  }, [fetchRiskAssessments]);

  const validRecords = riskAssessments.filter(r => r.overall_score !== undefined && r.overall_score >= 0);
  
  const overallRiskAvg = validRecords.length > 0 
    ? (validRecords.reduce((acc, r) => acc + (r.overall_score || 0), 0) / validRecords.length)
    : 0;
    
  const highRiskCount = riskAssessments.filter((r) => (r.predicted_delay_days || 0) > 0).length;

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans selection:bg-blue-100 selection:text-blue-900">
      
      {/* Background Decorative Elements */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-50/50 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-50/50 rounded-full blur-[120px]" />
      </div>

      <div className="max-w-[1600px] mx-auto p-6 md:p-8 lg:p-10">
        
        {/* A. Top Navigation */}
        <motion.header 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col md:flex-row justify-between items-start md:items-center mb-12 gap-4"
        >
          <div className="flex items-center gap-4">
            <div className="bg-blue-600 p-2.5 rounded-2xl text-white shadow-lg shadow-blue-200">
              <Shield size={28} />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
                OMNI-RISK
                <span className="text-blue-600">INTEL</span>
              </h1>
              <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-400">
                Autonomous Supply Chain Intelligence
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden md:flex flex-col items-end text-right">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">System Status</span>
              <div className="text-sm font-bold text-emerald-500 flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                Active Engine
              </div>
            </div>
            <div className="h-10 w-[1px] bg-slate-200 mx-2 hidden md:block" />
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 flex flex-col">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter leading-none mb-1">Local Time</span>
              <span className="text-sm font-mono font-bold text-slate-700">{currentTime}</span>
            </div>
          </div>
        </motion.header>

        {/* B. KPI Section */}
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12"
        >
          {[
            { label: "Overall Risk Index", value: overallRiskAvg.toFixed(1), icon: <Globe size={18} />, color: "text-blue-600" },
            { label: "Critical Alerts", value: highRiskCount, sub: `/ ${riskAssessments.length}`, icon: <AlertTriangle size={18} />, color: highRiskCount > 0 ? "text-rose-500" : "text-slate-400" },
            { label: "AI Confidence", value: "94.2%", icon: <Zap size={18} />, color: "text-amber-500" },
            { label: "Active Monitors", value: riskAssessments.length, icon: <RefreshCw size={18} />, color: "text-indigo-600" }
          ].map((kpi, idx) => (
            <motion.div 
              key={idx}
              variants={itemVariants}
              className="glass-card rounded-3xl p-6 relative overflow-hidden group hover:border-blue-200 transition-colors"
            >
              <div className={`p-2 rounded-xl bg-slate-50 w-fit mb-4 ${kpi.color} group-hover:bg-white transition-colors`}>
                {kpi.icon}
              </div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">{kpi.label}</h3>
              <div className="flex items-baseline gap-2">
                <span className={`text-4xl font-black tracking-tighter ${kpi.color}`}>
                  {kpi.value}
                </span>
                {kpi.sub && <span className="text-sm font-bold text-slate-400">{kpi.sub}</span>}
              </div>
              <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-blue-50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity -z-10" />
            </motion.div>
          ))}
        </motion.div>

        {/* C. Main Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Side Panel: Ingestion & Stats */}
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.5 }}
            className="lg:col-span-4 space-y-8"
          >
            {/* DATA INGESTION */}
            <section className="glass-card rounded-[2rem] p-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-sm font-black uppercase tracking-[0.15em] text-slate-900">
                  Data Ingestion
                </h2>
                <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                </div>
              </div>
              <div className="bg-slate-50/50 border-2 border-dashed border-slate-200 rounded-3xl p-2 hover:border-blue-300 hover:bg-blue-50/30 transition-all">
                <UploadZone onUploadComplete={handleUploadComplete} />
              </div>
            </section>

            {/* ANALYTICS */}
            <section className="glass-card rounded-[2rem] p-8">
              <h2 className="text-sm font-black uppercase tracking-[0.15em] text-slate-900 mb-6">
                Risk Distribution
              </h2>
              <div className="h-[320px] w-full">
                <AnalyticsPanel data={riskAssessments} />
              </div>
            </section>
          </motion.div>

          {/* Main Content: Intelligence Feed */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.6 }}
            className="lg:col-span-8"
          >
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
              <div>
                <h2 className="text-sm font-black uppercase tracking-[0.15em] text-slate-900">
                  Intelligence Feed
                </h2>
                <p className="text-xs text-slate-400 font-bold mt-1 uppercase tracking-wider">
                  Real-time Synthesis <span className="mx-2">•</span> {riskAssessments.length} Active Records
                </p>
              </div>
              <button 
                onClick={fetchRiskAssessments}
                className="bg-white border border-slate-200 text-slate-600 rounded-2xl px-5 py-2.5 text-xs font-black uppercase tracking-widest flex items-center gap-2 shadow-sm hover:shadow-md hover:border-blue-200 active:scale-95 transition-all group"
              >
                <RefreshCw size={14} className={`${isLoading ? "animate-spin" : "group-hover:rotate-180"} transition-transform duration-500`} />
                Sync Grid
              </button>
            </div>

            {/* Scrollable Feed Container */}
            <div className="relative">
              {isLoading && riskAssessments.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-[600px] bg-slate-50/50 border border-slate-200 rounded-[2.5rem] p-12 text-center">
                  <div className="relative mb-8">
                    <div className="w-20 h-20 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Shield size={24} className="text-blue-600" />
                    </div>
                  </div>
                  <h3 className="text-lg font-black text-slate-900 mb-2 uppercase tracking-tight">Synthesizing Data</h3>
                  <p className="text-sm text-slate-500 font-medium max-w-xs">Our AI agents are crawling global datasets to generate your risk profiles.</p>
                </div>
              ) : error ? (
                <div className="bg-rose-50 border border-rose-200 text-rose-600 p-12 rounded-[2.5rem] text-center shadow-sm">
                  <AlertTriangle size={48} className="mx-auto mb-4" />
                  <p className="text-lg font-black uppercase tracking-tight mb-2">Neural Link Failure</p>
                  <p className="font-bold text-sm opacity-80">{error}</p>
                </div>
              ) : riskAssessments.length === 0 ? (
                <div className="bg-white border border-slate-200 border-dashed rounded-[2.5rem] p-20 text-center flex flex-col items-center justify-center min-h-[600px]">
                  <div className="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center mb-8">
                    <Globe size={40} className="text-slate-200" />
                  </div>
                  <h3 className="text-xl font-black text-slate-900 mb-2 uppercase tracking-tight">Platform Standby</h3>
                  <p className="text-sm text-slate-400 font-bold max-w-sm uppercase tracking-wider">
                    Upload a supply schedule CSV to begin autonomous intelligence synthesis.
                  </p>
                </div>
              ) : (
                <motion.div 
                  variants={containerVariants}
                  initial="hidden"
                  animate="show"
                  className="grid grid-cols-1 md:grid-cols-2 gap-6"
                >
                  <AnimatePresence mode="popLayout">
                    {riskAssessments.map((assessment) => (
                      <motion.div
                        key={assessment.id}
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.4 }}
                      >
                        <SupplierCard
                          risk_assessment={assessment}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </motion.div>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
