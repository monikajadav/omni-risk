"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useDropzone, FileRejection } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { UploadCloud, CheckCircle, AlertCircle, FileText, Loader2, ShieldCheck } from "lucide-react";

interface UploadZoneProps {
  onUploadComplete: () => void;
}

const PHASES = [
  "Ingesting Logistics Manifest...",
  "Cross-Referencing Geopolitical Buffers...",
  "Initializing Climatic Risk Agents...",
  "Synthesizing Strategic Intelligence..."
];

export default function UploadZone({ onUploadComplete }: UploadZoneProps) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [currentPhaseIndex, setCurrentPhaseIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);

  const onDrop = useCallback(
    async (acceptedFiles: File[], fileRejections: FileRejection[]) => {
      if (isUploading || isCompleted) return;
      setError(null);

      if (fileRejections.length > 0) {
        setError("Invalid File Type. Requires CSV.");
        return;
      }

      if (acceptedFiles.length === 0) return;

      const file = acceptedFiles[0];
      setFileName(file.name);
      setIsUploading(true);
      setCurrentPhaseIndex(0);

      try {
        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch("http://localhost:8000/api/upload-schedules", {
          method: "POST",
          body: formData,
        });
        
        if (!response.ok) {
           const errorData = await response.json().catch(() => null);
           throw new Error(errorData?.detail || `Uplink failed: ${response.status}`);
        }
      } catch (err: any) {
        console.error("Upload failed", err);
        setError(err.message || "Connection failure.");
        setIsUploading(false);
        setCurrentPhaseIndex(0);
        setFileName(null);
      }
    },
    [isUploading, isCompleted]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "text/csv": [".csv"] },
    multiple: false,
    disabled: isUploading || isCompleted,
  });

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isUploading) {
      if (currentPhaseIndex < PHASES.length) {
        timer = setTimeout(() => {
          setCurrentPhaseIndex((prev) => prev + 1);
        }, 3500);
      } else {
        setIsUploading(false);
        setIsCompleted(true);
        onUploadComplete();
        setTimeout(() => {
          setIsCompleted(false);
          setFileName(null);
          setCurrentPhaseIndex(0);
          setError(null);
        }, 3000);
      }
    }
    return () => clearTimeout(timer);
  }, [isUploading, currentPhaseIndex, onUploadComplete]);

  return (
    <div
      {...getRootProps()}
      className={`w-full h-full min-h-[200px] text-center relative overflow-hidden group outline-none transition-all duration-500 flex flex-col justify-center items-center cursor-pointer rounded-3xl ${
        isDragActive ? "bg-blue-50/80 scale-[0.98]" : "bg-transparent"
      } ${isUploading || isCompleted ? "pointer-events-none" : ""}`}
    >
      <input {...getInputProps()} />

      {/* Decorative Scanner Line */}
      {isUploading && (
        <motion.div 
          initial={{ top: "-10%" }}
          animate={{ top: "110%" }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-blue-400 to-transparent z-10 opacity-50 shadow-[0_0_15px_rgba(59,130,246,0.5)]"
        />
      )}

      <div className="w-full flex flex-col items-center justify-center space-y-4 px-6">
        {!isUploading && !isCompleted && !fileName && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center gap-4"
          >
            <div className="w-16 h-16 rounded-2xl bg-white border border-slate-100 shadow-sm flex items-center justify-center text-blue-600 group-hover:scale-110 transition-transform duration-500">
              <UploadCloud size={32} />
            </div>
            <div>
              <p className="text-sm font-black text-slate-900 uppercase tracking-[0.2em]">
                {isDragActive ? "Release to Ingest" : "Initialize Ingestion"}
              </p>
              <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase tracking-widest opacity-60">
                Drag manifest CSV or click to browse
              </p>
            </div>
          </motion.div>
        )}

        {!isUploading && !isCompleted && fileName && (
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center gap-4">
            <div className="p-5 rounded-2xl bg-white text-blue-600 border border-slate-100 shadow-lg">
              <FileText size={32} />
            </div>
            <p className="text-xs font-black text-slate-900 uppercase tracking-widest">{fileName}</p>
            <div className="px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-[10px] font-black uppercase tracking-tighter">Ready for Scan</div>
          </motion.div>
        )}

        {isUploading && (
          <div className="flex flex-col items-center justify-center w-full space-y-6">
            <div className="relative">
               <Loader2 className="w-12 h-12 text-blue-600 animate-spin opacity-20" />
               <div className="absolute inset-0 flex items-center justify-center">
                 <ShieldCheck size={20} className="text-blue-600 animate-pulse" />
               </div>
            </div>
            
            <div className="h-4 w-full relative">
              <AnimatePresence mode="wait">
                {currentPhaseIndex < PHASES.length && (
                  <motion.p
                    key={currentPhaseIndex}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="text-[10px] font-black text-blue-600 uppercase tracking-[0.2em] absolute inset-0 text-center"
                  >
                    {PHASES[currentPhaseIndex]}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>

            <div className="w-48 h-1 bg-slate-100 rounded-full overflow-hidden">
              <motion.div 
                 initial={{ width: "0%" }}
                 animate={{ width: "100%" }}
                 transition={{ duration: 14, ease: "linear" }}
                 className="h-full bg-blue-600"
              />
            </div>
          </div>
        )}

        {isCompleted && (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.2)] flex items-center justify-center">
              <CheckCircle size={32} />
            </div>
            <p className="text-sm font-black text-emerald-700 uppercase tracking-[0.2em]">Intelligence Synced</p>
          </motion.div>
        )}

        {error && !isUploading && !isCompleted && (
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex items-center gap-2 text-rose-600 bg-rose-50 px-4 py-2 rounded-xl border border-rose-100">
            <AlertCircle size={14} />
            <span className="text-[10px] font-black uppercase tracking-widest">{error}</span>
          </motion.div>
        )}
      </div>
    </div>
  );
}
