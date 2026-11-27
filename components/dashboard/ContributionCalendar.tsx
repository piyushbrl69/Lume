"use client";

import React, { useState } from 'react';
import { format, subDays, parseISO } from 'date-fns';
import { Activity } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ContributionCalendarProps {
  data: Record<string, number>;
  mode?: 'tasks' | 'hours';
  targetHours?: number;
}

export default function ContributionCalendar({ 
  data, 
  mode = 'tasks', 
  targetHours = 4 
}: ContributionCalendarProps) {
  const [hoveredDate, setHoveredDate] = useState<{ date: string; value: number } | null>(null);

  // Generate the last 84 days (12 weeks) ending today
  const days = Array.from({ length: 84 }).map((_, i) => {
    const date = subDays(new Date(), 83 - i);
    return format(date, 'yyyy-MM-dd');
  });

  const getIntensityClass = (value: number) => {
    if (value <= 0) return 'bg-slate-100 dark:bg-slate-800/50';

    if (mode === 'hours') {
      const target = Math.max(0.5, targetHours);
      const ratio = value / target;

      // > 85%: Full dark
      if (ratio > 0.85) return 'bg-indigo-600 dark:bg-indigo-400';
      // 50% to 85%: Medium dark
      if (ratio >= 0.50) return 'bg-indigo-400 dark:bg-indigo-600';
      // > 0% up to 49% (includes 25%): Light color
      return 'bg-indigo-200 dark:bg-indigo-900/60';
    }

    // Default task count thresholds
    if (value === 1) return 'bg-indigo-200 dark:bg-indigo-900/60';
    if (value === 2 || value === 3) return 'bg-indigo-400 dark:bg-indigo-600';
    return 'bg-indigo-600 dark:bg-indigo-400';
  };

  const formatTooltipText = (value: number, dateStr: string) => {
    const formattedDate = format(parseISO(dateStr), 'MMM d');
    if (mode === 'hours') {
      const totalMins = Math.round(value * 60);
      if (totalMins === 0) return `0m · ${formattedDate}`;
      const hrs = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      const timeStr = hrs > 0 ? (mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`) : `${mins}m`;
      return `${timeStr} · ${formattedDate}`;
    }
    return `${value} ${value === 1 ? 'task' : 'tasks'} · ${formattedDate}`;
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-100 dark:border-slate-800 relative">
      {/* Fixed-height single-row header prevents wrapping/overflow */}
      <div className="flex items-center justify-between gap-2 mb-4 min-h-[24px]">
        <h3 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2 whitespace-nowrap shrink-0">
          <Activity size={18} className="text-indigo-500 shrink-0" />
          Activity Log
        </h3>
        
        {/* Right side swaps cleanly between Goal Badge and Hover Details */}
        <div className="flex items-center justify-end overflow-hidden">
          <AnimatePresence mode="wait">
            {hoveredDate ? (
              <motion.span
                key={hoveredDate.date}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.12 }}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 truncate whitespace-nowrap"
              >
                {formatTooltipText(hoveredDate.value, hoveredDate.date)}
              </motion.span>
            ) : (
              <motion.span
                key="goal-badge"
                initial={{ opacity: 0, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 3 }}
                transition={{ duration: 0.12 }}
                className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 whitespace-nowrap"
              >
                {mode === 'hours' ? `${targetHours}h Goal` : 'Tasks'}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-[repeat(12,minmax(0,1fr))] gap-1.5 sm:gap-2">
        {days.map((dayStr) => {
          const value = data[dayStr] || 0;
          return (
            <motion.div
              key={dayStr}
              whileHover={{ scale: 1.2 }}
              onMouseEnter={() => setHoveredDate({ date: dayStr, value })}
              onMouseLeave={() => setHoveredDate(null)}
              className={`aspect-square rounded-[4px] sm:rounded-md transition-colors cursor-pointer ${getIntensityClass(value)}`}
            />
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between text-[10px] text-slate-400 font-medium">
        <span>{mode === 'hours' ? `Target: ${targetHours}h/day` : 'Daily missions'}</span>
        <div className="flex items-center gap-2">
          <span>Less</span>
          <div className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-800/50" />
          <div className="w-3 h-3 rounded-sm bg-indigo-200 dark:bg-indigo-900/60" />
          <div className="w-3 h-3 rounded-sm bg-indigo-400 dark:bg-indigo-600" />
          <div className="w-3 h-3 rounded-sm bg-indigo-600 dark:bg-indigo-400" />
          <span>More</span>
        </div>
      </div>
    </div>
  );
}