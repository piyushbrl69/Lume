"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Sparkles, Menu, X, LayoutDashboard, 
  StickyNote, Timer, History, Wrench, Palette, Info, BrainCircuit, Map, HandHelping,
  AlertTriangle, Play
} from 'lucide-react';
import { useTheme, Theme } from './ThemeProvider';

const ACTIVE_SESSION_KEY = 'lume-active-quiz-session';

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Active Quiz Guard State
  const [hasActiveQuiz, setHasActiveQuiz] = useState(false);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);

  // Sync active quiz status across route changes and storage events
  useEffect(() => {
    const checkQuizStatus = () => {
      try {
        const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
        if (!raw) {
          setHasActiveQuiz(false);
          return;
        }
        const parsed = JSON.parse(raw);
        setHasActiveQuiz(Boolean(parsed?.hasStarted && Array.isArray(parsed?.quiz) && parsed.quiz.length > 0));
      } catch {
        setHasActiveQuiz(false);
      }
    };

    checkQuizStatus();
    window.addEventListener('storage', checkQuizStatus);
    window.addEventListener('lume-quiz-state-change', checkQuizStatus);
    return () => {
      window.removeEventListener('storage', checkQuizStatus);
      window.removeEventListener('lume-quiz-state-change', checkQuizStatus);
    };
  }, [pathname]);

  const navItems = [
    { name: 'The Hub', href: '/', icon: <LayoutDashboard size={20} /> },
    { name: 'Notes', href: '/notes', icon: <StickyNote size={20} /> },
    { name: 'Focus', href: '/focus', icon: <Timer size={20} /> },
    { name: 'History', href: '/history', icon: <History size={20} /> },
    { name: 'AI Quiz', href: '/quiz', icon: <BrainCircuit size={20} /> },
    { name: 'RoadMap', href: '/roadmap', icon: <Map size={20} /> },
    { name: 'Tools', href: '/tools', icon: <Wrench size={20} /> },
    { name: 'About', href: '/about', icon: <Info size={20} /> },
    { name: 'Help', href: '/help', icon: <HandHelping size={20} /> },
  ];

  const themes: { id: Theme; label: string; swatch: string }[] = [
    { id: 'light', label: 'Light', swatch: 'bg-slate-100 border-slate-300' },
    { id: 'sepia', label: 'Sepia', swatch: 'bg-[#eaddc5] border-[#d0c1a5]' },
    { id: 'matcha', label: 'Matcha', swatch: 'bg-[#d8ebde] border-[#a4bfa9]' },
    { id: 'dark', label: 'Dark', swatch: 'bg-slate-800 border-slate-600' },
    { id: 'midnight', label: 'OLED', swatch: 'bg-black border-slate-800' },
    { id: 'forest', label: 'Forest', swatch: 'bg-[#10261d] border-[#254034]' },
    { id: 'nord', label: 'Nord', swatch: 'bg-[#252c3b] border-[#4c566a]' },
    { id: 'rosewood', label: 'Rosewood', swatch: 'bg-[#291724] border-[#523249]' },
  ];

  const handleNavClick = (e: React.MouseEvent, href: string) => {
    // If user is currently on /quiz with an active started assessment and clicks another route
    if (pathname === '/quiz' && href !== '/quiz') {
      try {
        const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.hasStarted) {
            e.preventDefault();
            setMobileOpen(false);
            setPendingNavHref(href);
            return;
          }
        }
      } catch {
        // Ignore parse errors
      }
    }
    setMobileOpen(false);
  };

  const confirmLeaveQuiz = () => {
    if (!pendingNavHref) return;
    // Freeze elapsed time before leaving so timer pauses cleanly
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.hasStarted && parsed?.lastResumedAt) {
          const extra = Math.max(0, Math.floor((Date.now() - parsed.lastResumedAt) / 1000));
          parsed.accumulatedSeconds = (parsed.accumulatedSeconds || 0) + extra;
          parsed.lastResumedAt = null;
          localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(parsed));
        }
      }
    } catch {
      // Ignore storage errors
    }

    const destination = pendingNavHref;
    setPendingNavHref(null);
    router.push(destination);
  };

  return (
    <>
      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 z-40">
        <Link href="/" onClick={(e) => handleNavClick(e, '/')} className="text-xl font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-indigo-500" />
          Lume
        </Link>
        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Open menu"
        >
          <Menu size={24} />
        </button>
      </div>

      {/* Mobile backdrop */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="md:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
            onClick={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar / Drawer */}
      <div
        className={`w-64 h-screen bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 fixed flex flex-col transition-transform duration-500 ease-out z-50
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}
      >
        <div className="p-6 shrink-0 flex items-center justify-between group">
          <Link href="/" onClick={(e) => handleNavClick(e, '/')} className="flex items-center gap-2">
            <motion.div
              whileHover={{ rotate: 15, scale: 1.1 }}
              transition={{ type: "spring", stiffness: 300, damping: 10 }}
            >
              <Sparkles className="w-6 h-6 text-indigo-500" />
            </motion.div>
            <h1 className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
              Lume
            </h1>
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="md:hidden p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close menu"
          >
            <X size={22} />
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1 mt-2 overflow-y-auto custom-scrollbar relative">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            const showQuizBadge = item.href === '/quiz' && hasActiveQuiz;

            return (
              <Link 
                key={item.name} 
                href={item.href} 
                onClick={(e) => handleNavClick(e, item.href)}
                className="relative block rounded-xl outline-none"
              >
                {isActive && (
                  <motion.div
                    layoutId="sidebar-active-pill"
                    className="absolute inset-0 bg-indigo-50 dark:bg-indigo-900/30 rounded-xl border border-indigo-100 dark:border-indigo-800/50"
                    initial={false}
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                )}
                
                <motion.div 
                  whileHover={{ x: isActive ? 0 : 4 }}
                  className={`relative z-10 flex items-center justify-between px-4 py-2.5 text-sm font-medium transition-colors duration-200 ${
                    isActive
                      ? 'text-indigo-700 dark:text-indigo-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <motion.div
                      whileHover={!isActive ? { scale: 1.1, rotate: -5 } : {}}
                      transition={{ type: "spring", stiffness: 400, damping: 10 }}
                    >
                      {item.icon}
                    </motion.div>
                    {item.name}
                  </div>

                  {showQuizBadge && (
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                      Active
                    </span>
                  )}
                </motion.div>
              </Link>
            );
          })}
        </nav>

        {/* Theme Picker Section */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <div className="bg-slate-50 dark:bg-slate-950/50 rounded-2xl p-3 border border-slate-100 dark:border-slate-800/50">
            <div className="flex items-center gap-2 mb-3 px-1 text-xs font-bold text-slate-400 uppercase tracking-wider">
              <Palette size={14} />
              Appearance
            </div>
            
            <div className="grid grid-cols-4 gap-2.5 relative px-1">
              {themes.map((t) => {
                const isSelected = theme === t.id;
                return (
                  <motion.button
                    key={t.id}
                    onClick={() => setTheme(t.id)}
                    whileHover={{ scale: 1.12 }}
                    whileTap={{ scale: 0.9 }}
                    title={t.label}
                    className={`relative w-full aspect-square rounded-full border-2 transition-colors group overflow-hidden ${t.swatch} ${
                      isSelected 
                        ? 'border-transparent' 
                        : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-600'
                    }`}
                    aria-label={`Switch to ${t.label} theme`}
                  >
                    {isSelected && (
                      <motion.div 
                        layoutId="theme-selection-ring"
                        className="absolute inset-0 rounded-full border-[3px] border-indigo-500 shadow-[inset_0_0_0_2px_rgba(255,255,255,0.2)]"
                        transition={{ type: "spring", stiffness: 300, damping: 25 }}
                      />
                    )}
                  </motion.button>
                );
              })}
            </div>
            
            <motion.div 
              key={theme}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-2.5 text-center text-[10px] font-bold tracking-wide text-slate-400"
            >
              {themes.find(t => t.id === theme)?.label} Mode
            </motion.div>
          </div>
        </div>
      </div>

      {/* ACCIDENTAL NAVIGATION GUARD MODAL */}
      <AnimatePresence>
        {pendingNavHref && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPendingNavHref(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 shadow-2xl border border-amber-200/70 dark:border-amber-900/50 space-y-5"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-500 flex items-center justify-center shrink-0">
                  <AlertTriangle size={24} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                    Assessment in Progress
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    You have an active quiz running. Don&apos;t worry—if you leave, your answers are saved and your timer will automatically pause until you return.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={confirmLeaveQuiz}
                  className="px-4 py-3 rounded-xl font-bold text-xs text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
                >
                  Pause & Leave Page
                </button>
                <button
                  type="button"
                  onClick={() => setPendingNavHref(null)}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Play size={15} className="fill-current" /> Stay & Continue Quiz
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}