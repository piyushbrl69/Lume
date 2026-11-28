"use client";

import React, { useState, useEffect } from 'react';
import { CheckCircle2, Circle, Plus, Trash2, Repeat, Sun, ListTodo, ArrowRight, Sparkles } from 'lucide-react';
import { Task, TaskFrequency } from '@/app/HomeClient';
import { motion, AnimatePresence, Variants } from 'framer-motion';

interface DailyChecklistProps {
  tasks: Task[];
  existingSubjects: string[];
  onToggleTask: (id: string) => void;
  onAddTask: (text: string, subject: string, frequency: TaskFrequency) => void;
  onDeleteTask: (id: string) => void;
}

const getSubjectColor = (subject: string) => {
  const colors = [
    'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
    'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
    'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
    'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400',
  ];
  let hash = 0;
  for (let i = 0; i < subject.length; i++) {
    hash = subject.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

const listVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.06 }
  }
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 10, scale: 0.98 },
  show: { 
    opacity: 1, y: 0, scale: 1, 
    transition: { type: "spring", stiffness: 300, damping: 24 } 
  },
  exit: { opacity: 0, scale: 0.94, transition: { duration: 0.15 } }
};

export default function DailyChecklist({ 
  tasks, 
  existingSubjects, 
  onToggleTask, 
  onAddTask, 
  onDeleteTask 
}: DailyChecklistProps) {
  const [viewMode, setViewMode] = useState<'routine' | 'morning'>('routine');
  const [newTaskText, setNewTaskText] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [frequency, setFrequency] = useState<TaskFrequency>('once');

  useEffect(() => {
    const savedMode = localStorage.getItem('lume-checklist-mode') as 'routine' | 'morning';
    if (savedMode === 'morning' || savedMode === 'routine') {
      setViewMode(savedMode);
    }
  }, []);

  const switchMode = (mode: 'routine' | 'morning') => {
    setViewMode(mode);
    localStorage.setItem('lume-checklist-mode', mode);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    
    const subjectToUse = viewMode === 'morning' ? 'Morning Plan' : (newSubject.trim() || 'General');
    const freqToUse = viewMode === 'morning' ? 'once' : frequency;
    
    onAddTask(newTaskText, subjectToUse, freqToUse);
    setNewTaskText('');
  };

  const pendingTasks = tasks.filter(t => !t.completed);
  const completedTasks = tasks.filter(t => t.completed);
  const activeTask = pendingTasks[0];
  const queuedTasks = pendingTasks.slice(1);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 shadow-sm border border-slate-100 dark:border-slate-800">
      
      {/* HEADER + COMPACT MODE SWITCHER */}
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4 sm:mb-6">
        <div>
          <h2 className="text-base sm:text-xl font-bold text-slate-800 dark:text-white">
            {viewMode === 'morning' ? 'Morning Queue' : 'Daily Mission'}
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 hidden sm:block">
            {viewMode === 'morning' 
              ? 'Plan your day and knock tasks out one by one.' 
              : 'Manage subject goals and recurring routines.'}
          </p>
        </div>

        {/* Segmented Pill Toggle */}
        <div className="flex items-center p-0.5 sm:p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200/60 dark:border-slate-800">
          <button
            type="button"
            onClick={() => switchMode('routine')}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all ${
              viewMode === 'routine'
                ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <ListTodo size={13} className="sm:w-3.5 sm:h-3.5" />
            Routine
          </button>
          <button
            type="button"
            onClick={() => switchMode('morning')}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all ${
              viewMode === 'morning'
                ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <Sun size={13} className="sm:w-3.5 sm:h-3.5" />
            Morning
          </button>
        </div>
      </div>

      {/* INPUT FORM: Inline in Morning mode, compact 2-row grid on mobile in Routine mode */}
      <form 
        onSubmit={handleAdd} 
        className={viewMode === 'morning' ? 'flex flex-row gap-2 mb-4 sm:mb-6' : 'flex flex-col sm:flex-row gap-2 mb-4 sm:mb-6'}
      >
        <input 
          type="text" 
          placeholder={viewMode === 'morning' ? "Add task to morning queue..." : "Add a new mission..."}
          value={newTaskText}
          onChange={(e) => setNewTaskText(e.target.value)}
          className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 sm:px-4 sm:py-2.5 outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white text-xs sm:text-sm"
        />
        
        {viewMode === 'routine' ? (
          <div className="flex gap-1.5 sm:gap-2">
            <input 
              list="subject-list"
              placeholder="Subject..."
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              className="flex-1 sm:w-28 min-w-0 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white text-xs sm:text-sm"
            />
            <datalist id="subject-list">
              {existingSubjects.map(sub => (
                <option key={sub} value={sub} />
              ))}
            </datalist>

            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as TaskFrequency)}
              className="w-24 sm:w-32 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 outline-none focus:ring-2 focus:ring-indigo-500 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-medium cursor-pointer"
            >
              <option value="once">Once</option>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
              <option value="weekends">Weekends</option>
            </select>

            <motion.button 
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="submit" 
              className="px-3.5 sm:px-4 py-2 rounded-xl font-bold text-xs sm:text-sm text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shrink-0 flex items-center justify-center"
              aria-label="Add Task"
            >
              <Plus size={18} />
            </motion.button>
          </div>
        ) : (
          <motion.button 
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            type="submit" 
            className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white bg-amber-500 hover:bg-amber-600 transition-colors shrink-0 flex items-center justify-center gap-1"
          >
            <Plus size={16} />
            <span>Add</span>
          </motion.button>
        )}
      </form>

      {/* TASK LIST AREA */}
      <AnimatePresence mode="wait">
        {viewMode === 'routine' ? (
          <motion.div 
            key="routine-view"
            variants={listVariants}
            initial="hidden"
            animate="show"
            exit={{ opacity: 0 }}
            className="space-y-2.5 sm:space-y-3"
          >
            <AnimatePresence mode="popLayout">
              {tasks.length === 0 ? (
                <motion.p 
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="text-center text-slate-500 py-5 text-xs sm:text-sm italic"
                >
                  No missions for today. Take a break!
                </motion.p>
              ) : (
                tasks.map(task => (
                  <motion.div 
                    layout
                    variants={itemVariants}
                    initial="hidden"
                    animate="show"
                    exit="exit"
                    key={task.id} 
                    className={`group flex items-center justify-between p-3 sm:p-4 rounded-xl sm:rounded-2xl border transition-colors cursor-pointer ${
                      task.completed 
                        ? 'bg-slate-50 border-slate-100 dark:bg-slate-950/50 dark:border-slate-800/50 opacity-60' 
                        : 'bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700'
                    }`}
                    onClick={() => onToggleTask(task.id)}
                  >
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                      <motion.button 
                        whileTap={{ scale: 0.8 }}
                        className={`shrink-0 transition-colors ${task.completed ? 'text-indigo-500' : 'text-slate-400 hover:text-indigo-500'}`}
                      >
                        {task.completed ? <CheckCircle2 size={20} className="sm:w-6 sm:h-6" /> : <Circle size={20} className="sm:w-6 sm:h-6" />}
                      </motion.button>
                      
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 sm:mb-1">
                          <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md inline-block ${getSubjectColor(task.subject)}`}>
                            {task.subject}
                          </span>

                          {task.frequency && task.frequency !== 'once' && (
                            <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-1.5 py-0.5 rounded-md border border-indigo-100 dark:border-indigo-900/50 capitalize">
                              <Repeat size={9} />
                              {task.frequency}
                            </span>
                          )}
                        </div>

                        <p className={`font-medium text-xs sm:text-base truncate sm:whitespace-normal transition-colors ${task.completed ? 'text-slate-500 line-through' : 'text-slate-800 dark:text-slate-200'}`}>
                          {task.text}
                        </p>
                      </div>
                    </div>

                    <motion.button 
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={(e) => { e.stopPropagation(); onDeleteTask(task.id); }}
                      className="text-slate-400 hover:text-rose-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1.5 shrink-0"
                    >
                      <Trash2 size={16} />
                    </motion.button>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div
            key="morning-view"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-3.5 sm:space-y-5"
          >
            {tasks.length === 0 ? (
              <div className="text-center py-5 sm:py-8 px-3 bg-amber-50/40 dark:bg-amber-950/10 rounded-xl sm:rounded-2xl border border-dashed border-amber-200 dark:border-amber-900/40">
                <Sun className="mx-auto text-amber-500 mb-1.5" size={20} />
                <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">Start your morning strong.</p>
                <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">Add tasks above to build your step-by-step queue.</p>
              </div>
            ) : (
              <>
                {/* 1. CURRENT ACTIVE FOCUS CARD */}
                {activeTask ? (
                  <motion.div
                    layout
                    key={activeTask.id}
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50/60 dark:from-amber-950/30 dark:to-slate-900 border-2 border-amber-400/70 dark:border-amber-600/50 shadow-sm relative group"
                  >
                    <div className="flex items-center justify-between mb-2 sm:mb-3">
                      <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-400 bg-amber-200/60 dark:bg-amber-900/50 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md">
                        <ArrowRight size={11} /> Up Next (1 of {pendingTasks.length})
                      </span>
                      <button
                        onClick={() => onDeleteTask(activeTask.id)}
                        className="text-slate-400 hover:text-rose-500 p-1 transition-colors"
                        title="Remove task"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm sm:text-lg font-bold text-slate-800 dark:text-white leading-snug">
                        {activeTask.text}
                      </p>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.92 }}
                        onClick={() => onToggleTask(activeTask.id)}
                        className="shrink-0 flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs sm:text-sm px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl shadow-sm transition-colors"
                      >
                        <CheckCircle2 size={16} />
                        Done
                      </motion.button>
                    </div>
                  </motion.div>
                ) : (
                  <div className="p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 text-center">
                    <Sparkles className="mx-auto text-emerald-500 mb-1" size={20} />
                    <p className="text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-300">All morning tasks cleared!</p>
                    <p className="text-[11px] sm:text-xs text-emerald-600/80 dark:text-emerald-400/70 mt-0.5">Add more above or enjoy your free time.</p>
                  </div>
                )}

                {/* 2. UPCOMING QUEUE */}
                {queuedTasks.length > 0 && (
                  <div className="space-y-1.5 sm:space-y-2">
                    <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1">
                      Queued Next ({queuedTasks.length})
                    </p>
                    <div className="space-y-1.5 sm:space-y-2">
                      {queuedTasks.map((task, idx) => (
                        <div
                          key={task.id}
                          onClick={() => onToggleTask(task.id)}
                          className="group flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800/80 hover:border-amber-300 dark:hover:border-amber-800 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[9px] sm:text-[10px] font-bold text-slate-500 flex items-center justify-center shrink-0">
                              {idx + 2}
                            </span>
                            <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                              {task.text}
                            </span>
                          </div>
                          <button
                            onClick={(e) => { e.stopPropagation(); onDeleteTask(task.id); }}
                            className="text-slate-400 hover:text-rose-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1 transition-opacity shrink-0"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. COMPLETED ITEMS */}
                {completedTasks.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                    <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1">
                      Completed ({completedTasks.length})
                    </p>
                    <div className="space-y-1">
                      {completedTasks.map(task => (
                        <div
                          key={task.id}
                          onClick={() => onToggleTask(task.id)}
                          className="group flex items-center justify-between px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl opacity-55 hover:opacity-80 transition-opacity cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                            <span className="text-xs sm:text-sm font-medium text-slate-500 line-through truncate">
                              {task.text}
                            </span>
                          </div>
                          <button
                            onClick={(e) => { e.stopPropagation(); onDeleteTask(task.id); }}
                            className="text-slate-400 hover:text-rose-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1 shrink-0"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}