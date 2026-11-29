"use client";

import { format } from 'date-fns';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BrainCircuit, Upload, Sparkles, CheckCircle2, XCircle, RefreshCw,
  FileText, PieChart, Target, ArrowRight, Key, AlertTriangle, X, Check,
  Trash2, Flame, HelpCircle, Award, ExternalLink, SkipForward, Timer,
  ShieldCheck, Play, RotateCcw
} from 'lucide-react';

type QuizQuestion = {
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
};

type ExamPreset = {
  id: string;
  name: string;
  positive: number;
  negative: number;
  tag: string;
};

type ActiveQuizSession = {
  quiz: QuizQuestion[];
  quizTitle: string;
  isDrillSession: boolean;
  examName: string;
  positiveMark: number;
  negativeMark: number;
  hasStarted: boolean;
  accumulatedSeconds: number;
  lastResumedAt: number | null;
  currentIndex: number;
  selectedAnswer: string | null;
  isSkipped: boolean;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  userAnswers: string[];
};

const ACTIVE_SESSION_KEY = 'lume-active-quiz-session';

const EXAM_PATTERNS: ExamPreset[] = [
  { id: 'standard', name: 'Standard', positive: 1, negative: 0, tag: '+1 / 0' },
  { id: 'afcat', name: 'AFCAT', positive: 3, negative: 1, tag: '+3 / -1' },
  { id: 'cds', name: 'CDS', positive: 0.83, negative: 0.27, tag: '+0.83 / -0.27' },
  { id: 'gate', name: 'GATE', positive: 2, negative: 0.66, tag: '+2 / -0.66' },
  { id: 'ssc', name: 'SSC / RRB', positive: 2, negative: 0.5, tag: '+2 / -0.5' },
  { id: 'custom', name: 'Custom', positive: 4, negative: 1, tag: 'Custom' },
];

export default function QuizPage() {
  const [topic, setTopic] = useState('');
  const [quizTitle, setQuizTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const [questionCount, setQuestionCount] = useState<number>(5);
  const [isCustomCount, setIsCustomCount] = useState<boolean>(false);
  const [customCountInput, setCustomCountInput] = useState<string>('15');

  const [selectedPatternId, setSelectedPatternId] = useState<string>('standard');
  const [examName, setExamName] = useState<string>('Standard');
  const [positiveMark, setPositiveMark] = useState<number>(1);
  const [negativeMark, setNegativeMark] = useState<number>(0);

  const [isGenerating, setIsGenerating] = useState(false);
  const [quiz, setQuiz] = useState<QuizQuestion[] | null>(null);
  const [isDrillSession, setIsDrillSession] = useState(false);

  // Briefing & Pause-Aware Live Timer State
  const [hasStarted, setHasStarted] = useState(false);
  const [accumulatedSeconds, setAccumulatedSeconds] = useState(0);
  const [lastResumedAt, setLastResumedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [finalDurationSeconds, setFinalDurationSeconds] = useState(0);
  const [wasRestored, setWasRestored] = useState(false);

  // Active Quiz State
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [isSkipped, setIsSkipped] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [skippedCount, setSkippedCount] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [userAnswers, setUserAnswers] = useState<string[]>([]);

  // Modals
  const [userApiKey, setUserApiKey] = useState('');
  const [tempApiKey, setTempApiKey] = useState('');
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);

  const [fallbackModal, setFallbackModal] = useState<{
    open: boolean;
    errorMessage: string;
    pendingTopic: string;
    pendingTitle: string;
    pendingFile: File | null;
    pendingCount: number;
    pendingExamStyle: string;
  } | null>(null);

  const hasInitializedRef = useRef(false);

  const notifySidebar = () => {
    window.dispatchEvent(new Event('lume-quiz-state-change'));
  };

  const persistSession = useCallback((snapshot: ActiveQuizSession) => {
    try {
      localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(snapshot));
      notifySidebar();
    } catch (e) {
      console.error('Failed to persist active quiz session:', e);
    }
  }, []);

  const clearPersistedSession = useCallback(() => {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
    notifySidebar();
  }, []);

  const handleSelectPattern = (preset: ExamPreset) => {
    setSelectedPatternId(preset.id);
    if (preset.id === 'custom') {
      setExamName('');
      setPositiveMark(4);
      setNegativeMark(1);
    } else {
      setExamName(preset.name);
      setPositiveMark(preset.positive);
      setNegativeMark(preset.negative);
    }
  };

  const runQuizGeneration = useCallback(
    async (
      targetTopic: string,
      targetTitle: string,
      targetFile: File | null,
      targetCount: number,
      targetExamStyle: string,
      forcePresetKey = false
    ) => {
      if (!targetTopic.trim() && !targetFile) return;

      setIsGenerating(true);
      setQuiz(null);
      setFallbackModal(null);
      setWasRestored(false);
      clearPersistedSession();

      try {
        const formData = new FormData();
        if (targetTopic.trim()) formData.append('topic', targetTopic);
        if (targetFile) formData.append('file', targetFile);
        formData.append('count', targetCount.toString());
        formData.append('examStyle', targetExamStyle || 'Standard');

        const savedKey = localStorage.getItem('lume-user-gemini-key') || '';
        const headers: Record<string, string> = {};

        if (savedKey && !forcePresetKey) {
          headers['x-user-gemini-key'] = savedKey;
        } else if (forcePresetKey) {
          headers['x-use-preset-key'] = 'true';
        }

        const res = await fetch('/api/quiz', {
          method: 'POST',
          headers,
          body: formData,
        });

        const data = await res.json();

        if (!res.ok) {
          if (data.code === 'USER_KEY_FAILED') {
            setFallbackModal({
              open: true,
              errorMessage:
                data.error || 'Your personal Gemini API key failed or hit its rate limit.',
              pendingTopic: targetTopic,
              pendingTitle: targetTitle,
              pendingFile: targetFile,
              pendingCount: targetCount,
              pendingExamStyle: targetExamStyle,
            });
            return;
          }
          throw new Error(data.error || 'Generation failed');
        }

        const resolvedTitle =
          targetTitle || targetTopic.trim() || (targetFile ? targetFile.name : 'General Knowledge');
        const isDrill = Boolean(targetTopic.startsWith('Create a targeted remedial'));

        setQuiz(data);
        setQuizTitle(resolvedTitle);
        setHasStarted(false);
        setAccumulatedSeconds(0);
        setLastResumedAt(null);
        setElapsedSeconds(0);
        setCurrentIndex(0);
        setSelectedAnswer(null);
        setIsSkipped(false);
        setCorrectCount(0);
        setWrongCount(0);
        setSkippedCount(0);
        setIsFinished(false);
        setUserAnswers([]);

        persistSession({
          quiz: data,
          quizTitle: resolvedTitle,
          isDrillSession: isDrill,
          examName: targetExamStyle || 'Standard',
          positiveMark,
          negativeMark,
          hasStarted: false,
          accumulatedSeconds: 0,
          lastResumedAt: null,
          currentIndex: 0,
          selectedAnswer: null,
          isSkipped: false,
          correctCount: 0,
          wrongCount: 0,
          skippedCount: 0,
          userAnswers: [],
        });
      } catch (err: any) {
        alert(
          err?.message ||
            'Failed to generate quiz. Check the Help guide at the bottom if this persists.'
        );
      } finally {
        setIsGenerating(false);
      }
    },
    [clearPersistedSession, persistSession, positiveMark, negativeMark]
  );

  // 1. INITIAL LOAD: Restore active session (and resume paused timer) OR handle Drill handoff
  useEffect(() => {
    const storedKey = localStorage.getItem('lume-user-gemini-key') || '';
    setUserApiKey(storedKey);
    setTempApiKey(storedKey);

    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    const drillPrompt = localStorage.getItem('lume-drill-topic');
    const drillLabel = localStorage.getItem('lume-drill-label') || 'Weak Spot Drill';
    const drillCountStr = localStorage.getItem('lume-drill-count');

    if (drillPrompt) {
      localStorage.removeItem('lume-drill-topic');
      localStorage.removeItem('lume-drill-label');
      localStorage.removeItem('lume-drill-count');

      const parsedCount = drillCountStr ? parseInt(drillCountStr, 10) : 5;
      setTopic(drillLabel);
      setQuestionCount(parsedCount);
      setIsDrillSession(true);

      runQuizGeneration(drillPrompt, drillLabel, null, parsedCount, 'Standard', false);
      return;
    }

    const savedSessionRaw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (savedSessionRaw) {
      try {
        const saved: ActiveQuizSession = JSON.parse(savedSessionRaw);
        if (saved && Array.isArray(saved.quiz) && saved.quiz.length > 0) {
          setQuiz(saved.quiz);
          setQuizTitle(saved.quizTitle);
          setIsDrillSession(saved.isDrillSession);
          setExamName(saved.examName);
          setPositiveMark(saved.positiveMark);
          setNegativeMark(saved.negativeMark);
          setHasStarted(saved.hasStarted);
          setCurrentIndex(saved.currentIndex);
          setSelectedAnswer(saved.selectedAnswer);
          setIsSkipped(saved.isSkipped);
          setCorrectCount(saved.correctCount);
          setWrongCount(saved.wrongCount);
          setSkippedCount(saved.skippedCount);
          setUserAnswers(saved.userAnswers || []);

          if (saved.hasStarted) {
            const baseAcc = saved.accumulatedSeconds || 0;
            const now = Date.now();
            setAccumulatedSeconds(baseAcc);
            setLastResumedAt(now);
            setElapsedSeconds(baseAcc);
            setWasRestored(true);

            // Resume timer cleanly from right now
            persistSession({
              ...saved,
              accumulatedSeconds: baseAcc,
              lastResumedAt: now,
            });
          }
        }
      } catch (e) {
        console.error('Could not parse saved quiz session:', e);
        localStorage.removeItem(ACTIVE_SESSION_KEY);
      }
    }
  }, [runQuizGeneration, persistSession]);

  // 2. LIVE TIMER TICK (accumulatedSeconds + live delta since lastResumedAt)
  useEffect(() => {
    if (!quiz || !hasStarted || isFinished || !lastResumedAt) return;

    const interval = setInterval(() => {
      const liveDelta = Math.max(0, Math.floor((Date.now() - lastResumedAt) / 1000));
      setElapsedSeconds(accumulatedSeconds + liveDelta);
    }, 1000);

    return () => clearInterval(interval);
  }, [quiz, hasStarted, isFinished, accumulatedSeconds, lastResumedAt]);

  // 3. FREEZE TIMER ON PAGE REFRESH / TAB CLOSE & WARN USER
  useEffect(() => {
    if (!quiz || !hasStarted || isFinished) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Save exact accumulated seconds right before browser unloads
      try {
        const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
        if (raw) {
          const parsed: ActiveQuizSession = JSON.parse(raw);
          if (parsed.hasStarted && parsed.lastResumedAt) {
            const extra = Math.max(0, Math.floor((Date.now() - parsed.lastResumedAt) / 1000));
            parsed.accumulatedSeconds = (parsed.accumulatedSeconds || 0) + extra;
            parsed.lastResumedAt = null;
            localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(parsed));
          }
        }
      } catch {
        // Ignore
      }

      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [quiz, hasStarted, isFinished]);

  const handleStartAssessment = () => {
    const now = Date.now();
    setHasStarted(true);
    setAccumulatedSeconds(0);
    setLastResumedAt(now);
    setElapsedSeconds(0);
    setWasRestored(false);

    if (quiz) {
      persistSession({
        quiz,
        quizTitle,
        isDrillSession,
        examName,
        positiveMark,
        negativeMark,
        hasStarted: true,
        accumulatedSeconds: 0,
        lastResumedAt: now,
        currentIndex,
        selectedAnswer,
        isSkipped,
        correctCount,
        wrongCount,
        skippedCount,
        userAnswers,
      });
    }
  };

  const handleDiscardQuiz = () => {
    clearPersistedSession();
    setQuiz(null);
    setHasStarted(false);
    setAccumulatedSeconds(0);
    setLastResumedAt(null);
    setElapsedSeconds(0);
    setWasRestored(false);
    setIsFinished(false);
    setCorrectCount(0);
    setWrongCount(0);
    setSkippedCount(0);
    setCurrentIndex(0);
    setSelectedAnswer(null);
    setIsSkipped(false);
    setFile(null);
    setUserAnswers([]);
    setIsDrillSession(false);
  };

  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tempApiKey.trim();
    if (cleaned) {
      localStorage.setItem('lume-user-gemini-key', cleaned);
      setUserApiKey(cleaned);
    } else {
      localStorage.removeItem('lume-user-gemini-key');
      setUserApiKey('');
    }
    setIsKeyModalOpen(false);
  };

  const handleRemoveApiKey = () => {
    localStorage.removeItem('lume-user-gemini-key');
    setUserApiKey('');
    setTempApiKey('');
    setIsKeyModalOpen(false);
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setIsDrillSession(false);
    const activeExam = examName.trim() || 'Standard';
    const baseLabel = topic.trim() || (file ? file.name : 'General Knowledge');
    const fullLabel = activeExam !== 'Standard' ? `${baseLabel} (${activeExam})` : baseLabel;

    runQuizGeneration(topic, fullLabel, file, questionCount, activeExam, false);
  };

  const handleAnswer = (option: string) => {
    if (selectedAnswer || isSkipped || !quiz) return;
    setSelectedAnswer(option);

    const isRight = option === quiz[currentIndex].correctAnswer;
    const nextCorrect = isRight ? correctCount + 1 : correctCount;
    const nextWrong = !isRight ? wrongCount + 1 : wrongCount;

    if (isRight) setCorrectCount(nextCorrect);
    else setWrongCount(nextWrong);

    persistSession({
      quiz,
      quizTitle,
      isDrillSession,
      examName,
      positiveMark,
      negativeMark,
      hasStarted,
      accumulatedSeconds,
      lastResumedAt,
      currentIndex,
      selectedAnswer: option,
      isSkipped: false,
      correctCount: nextCorrect,
      wrongCount: nextWrong,
      skippedCount,
      userAnswers,
    });
  };

  const handleSkipQuestion = () => {
    if (selectedAnswer || isSkipped || !quiz) return;
    setIsSkipped(true);
    const nextSkipped = skippedCount + 1;
    setSkippedCount(nextSkipped);

    persistSession({
      quiz,
      quizTitle,
      isDrillSession,
      examName,
      positiveMark,
      negativeMark,
      hasStarted,
      accumulatedSeconds,
      lastResumedAt,
      currentIndex,
      selectedAnswer: null,
      isSkipped: true,
      correctCount,
      wrongCount,
      skippedCount: nextSkipped,
      userAnswers,
    });
  };

  const nextQuestion = () => {
    if (!quiz) return;
    const recordedAnswer = isSkipped ? 'Skipped' : selectedAnswer!;
    const updatedAnswers = [...userAnswers, recordedAnswer];

    if (currentIndex < quiz.length - 1) {
      const nextIdx = currentIndex + 1;
      setUserAnswers(updatedAnswers);
      setCurrentIndex(nextIdx);
      setSelectedAnswer(null);
      setIsSkipped(false);

      persistSession({
        quiz,
        quizTitle,
        isDrillSession,
        examName,
        positiveMark,
        negativeMark,
        hasStarted,
        accumulatedSeconds,
        lastResumedAt,
        currentIndex: nextIdx,
        selectedAnswer: null,
        isSkipped: false,
        correctCount,
        wrongCount,
        skippedCount,
        userAnswers: updatedAnswers,
      });
    } else {
      setFinalDurationSeconds(elapsedSeconds);
      setIsFinished(true);
      setWasRestored(false);
      clearPersistedSession();

      const storedHistory = JSON.parse(localStorage.getItem('quiz-history') || '[]');
      const newStat = {
        id: Date.now().toString(),
        date: format(new Date(), 'yyyy-MM-dd'),
        topic: quizTitle || topic.trim() || (file ? file.name : 'General Knowledge'),
        score: correctCount,
        total: quiz.length,
        details: quiz.map((q, i) => ({
          question: q.question,
          options: q.options,
          correctAnswer: q.correctAnswer,
          userAnswer: updatedAnswers[i],
          explanation: q.explanation,
        })),
      };
      localStorage.setItem('quiz-history', JSON.stringify([...storedHistory, newStat]));
    }
  };

  const formatTimer = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const rawNetMarks = correctCount * positiveMark - wrongCount * negativeMark;
  const netMarks = Number(rawNetMarks.toFixed(2));
  const maxPossibleMarks = Number(((quiz?.length || questionCount) * positiveMark).toFixed(2));

  const getScoreColor = (percentage: number) => {
    if (percentage >= 80) return 'text-emerald-500';
    if (percentage >= 50) return 'text-amber-500';
    return 'text-rose-500';
  };

  return (
    <main className="p-4 sm:p-6 md:p-8 max-w-5xl mx-auto w-full min-h-screen flex flex-col justify-between bg-slate-50 dark:bg-slate-950">
      <div className="space-y-6 sm:space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 dark:text-white flex items-center gap-3">
              <BrainCircuit className="text-indigo-500 shrink-0" size={32} />
              AI Quiz Generator
            </h1>
            <p className="text-slate-500 mt-1.5 text-sm sm:text-base">
              Turn any topic or PDF into an exam-calibrated practice test.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setTempApiKey(userApiKey);
                setIsKeyModalOpen(true);
              }}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors border ${
                userApiKey
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800'
              }`}
              title="Configure your personal Gemini API key"
            >
              <Key size={16} />
              <span>{userApiKey ? 'Custom Key Active' : 'API Key'}</span>
            </button>

            <Link
              href="/analysis"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 dark:text-indigo-400 shrink-0"
            >
              <PieChart size={16} />
              View Analysis
            </Link>
          </div>
        </header>

        {/* 1. GENERATOR FORM */}
        {!quiz && !isGenerating && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-4xl mx-auto bg-white dark:bg-slate-900 p-5 sm:p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800"
          >
            <form onSubmit={handleGenerate} className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pb-6 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                      Number of Questions
                    </label>
                    <span className="text-[11px] font-bold text-indigo-500">
                      {questionCount} Qs Selected
                    </span>
                  </div>

                  <div className="flex gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800/60 rounded-2xl border border-slate-200/70 dark:border-slate-800">
                    {[5, 10, 20].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          setIsCustomCount(false);
                          setQuestionCount(num);
                        }}
                        className={`flex-1 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all ${
                          !isCustomCount && questionCount === num
                            ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                            : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                        }`}
                      >
                        {num} Qs
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomCount(true);
                        const parsed = parseInt(customCountInput, 10);
                        if (parsed > 0) setQuestionCount(parsed);
                      }}
                      className={`flex-1 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all ${
                        isCustomCount
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                          : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                      }`}
                    >
                      Custom
                    </button>
                  </div>

                  <AnimatePresence>
                    {isCustomCount && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden pt-1"
                      >
                        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2">
                          <span className="text-xs font-semibold text-slate-500">
                            Enter count (1–50):
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={customCountInput}
                            onChange={(e) => {
                              setCustomCountInput(e.target.value);
                              const val = parseInt(e.target.value, 10);
                              if (!isNaN(val) && val >= 1 && val <= 50) {
                                setQuestionCount(val);
                              }
                            }}
                            className="w-20 ml-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-right text-sm font-bold text-indigo-600 dark:text-indigo-400 outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Award size={15} className="text-indigo-500" />
                      Exam Pattern & Marking
                    </label>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      +{positiveMark} / -{negativeMark}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {EXAM_PATTERNS.map((preset) => {
                      const active = selectedPatternId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectPattern(preset)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                              : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                          }`}
                        >
                          {preset.name}{' '}
                          <span
                            className={`text-[10px] ${
                              active ? 'text-indigo-200' : 'text-slate-400'
                            }`}
                          >
                            ({preset.tag})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence>
                    {selectedPatternId === 'custom' && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden pt-1"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-50 dark:bg-slate-950 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                          <div className="sm:col-span-1">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                              Exam Level
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. UPSC, JEE..."
                              value={examName}
                              onChange={(e) => setExamName(e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-emerald-600 uppercase mb-1">
                              Correct (+)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={positiveMark}
                              onChange={(e) =>
                                setPositiveMark(Math.max(0, parseFloat(e.target.value) || 0))
                              }
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-emerald-600 outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-rose-500 uppercase mb-1">
                              Wrong (-)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={negativeMark}
                              onChange={(e) =>
                                setNegativeMark(Math.max(0, parseFloat(e.target.value) || 0))
                              }
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-rose-500 outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-6 items-stretch">
                <div className="md:col-span-2 flex flex-col justify-center space-y-2.5">
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">
                    Topic Focus
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Modern Indian History, DBMS..."
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-4 outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white transition-all shadow-sm font-medium text-sm"
                  />
                  <p className="text-[11px] text-slate-400">
                    AI will match{' '}
                    <span className="font-bold text-slate-600 dark:text-slate-300">
                      {examName.trim() || 'Standard'}
                    </span>{' '}
                    difficulty & traps.
                  </p>
                </div>

                <div className="hidden md:flex flex-col items-center justify-center shrink-0">
                  <div className="w-px h-14 bg-slate-200 dark:bg-slate-800 rounded-full"></div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest my-2.5">
                    OR
                  </span>
                  <div className="w-px h-14 bg-slate-200 dark:bg-slate-800 rounded-full"></div>
                </div>

                <div className="flex md:hidden items-center gap-4 py-1">
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800"></div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    OR
                  </span>
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800"></div>
                </div>

                <div className="md:col-span-2 flex flex-col h-full">
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2.5">
                    Source Material
                  </label>
                  <label className="flex flex-col items-center justify-center w-full flex-1 min-h-[130px] p-5 bg-slate-50 dark:bg-slate-950 hover:bg-indigo-50/50 dark:hover:bg-indigo-900/10 text-slate-600 dark:text-slate-300 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600 cursor-pointer transition-all shadow-sm group">
                    {file ? (
                      <div className="flex items-center gap-3 text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50 dark:bg-indigo-900/30 px-4 py-2.5 rounded-xl max-w-full truncate text-sm">
                        <FileText size={18} className="shrink-0" />
                        <span className="truncate">{file.name}</span>
                      </div>
                    ) : (
                      <>
                        <div className="w-11 h-11 bg-white dark:bg-slate-800 rounded-full flex items-center justify-center shadow-sm mb-2.5 group-hover:scale-110 transition-transform">
                          <Upload
                            size={18}
                            className="text-slate-400 group-hover:text-indigo-500 transition-colors"
                          />
                        </div>
                        <span className="text-sm font-bold text-slate-700 dark:text-slate-300 text-center">
                          Upload PDF Document
                        </span>
                        <span className="text-xs font-medium text-slate-400 mt-1 text-center">
                          Extract questions from notes
                        </span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={!topic.trim() && !file}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed text-base"
              >
                <Sparkles size={20} /> Generate{' '}
                {examName.trim() ? `${examName.trim()} ` : ''}Assessment
              </motion.button>
            </form>
          </motion.section>
        )}

        {/* 2. LOADING STATE */}
        {isGenerating && (
          <div className="max-w-2xl mx-auto py-32 text-center flex flex-col items-center">
            <RefreshCw size={48} className="text-indigo-500 animate-spin mb-6" />
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-2">
              {isDrillSession
                ? 'Building your weak-spot drill...'
                : `Crafting ${examName.trim() || 'Custom'} Level Questions...`}
            </h2>
            <p className="text-slate-500 font-medium">
              {userApiKey
                ? 'Using your personal Gemini API key...'
                : `Generating ${questionCount} questions (+${positiveMark} / -${negativeMark} scheme).`}
            </p>
          </div>
        )}

        {/* 3. PRE-START BRIEFING & INSTRUCTIONS SCREEN */}
        {quiz && !hasStarted && !isFinished && !isGenerating && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-2xl mx-auto bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 space-y-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={26} />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                    Ready to Begin
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-white leading-snug">
                    Quiz Generated Successfully
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDiscardQuiz}
                className="text-xs font-bold text-slate-400 hover:text-rose-500 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1 shrink-0"
                title="Discard this quiz"
              >
                <RotateCcw size={14} /> Discard
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Questions
                </p>
                <p className="text-lg font-black text-slate-800 dark:text-white mt-0.5">
                  {quiz.length}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Pattern
                </p>
                <p className="text-sm sm:text-base font-black text-indigo-600 dark:text-indigo-400 mt-1 truncate">
                  {examName || 'Standard'}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Marking
                </p>
                <p className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  +{positiveMark} / -{negativeMark}
                </p>
              </div>
            </div>

            <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 rounded-2xl p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-xs sm:text-sm">
                <ShieldCheck size={18} className="text-amber-500 shrink-0" />
                Session Protection & Instructions
              </div>
              <ul className="space-y-1.5 text-xs sm:text-sm text-amber-900/80 dark:text-amber-200/80 pl-1">
                <li>
                  • <strong>Auto-Saved & Protected:</strong> Accidental sidebar clicks will ask for confirmation first, and if you leave or refresh, your answers and timer pause automatically until you return.
                </li>
                <li>
                  • <strong>Live Stopwatch:</strong> A timer starts at the top once you click <em>Start Assessment</em> to track your pacing.
                </li>
                {negativeMark > 0 && (
                  <li>
                    • <strong>Negative Marking Active:</strong> Each wrong answer deducts <strong>-{negativeMark}</strong> marks. Use the <em>Skip</em> button if unsure.
                  </li>
                )}
              </ul>
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              type="button"
              onClick={handleStartAssessment}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-md text-base"
            >
              <Play size={18} className="fill-current" /> Start Assessment
            </motion.button>
          </motion.section>
        )}

        {/* 4. ACTIVE QUIZ UI (WITH TOP LIVE TIMER & RESTORED BANNER) */}
        {quiz && hasStarted && !isFinished && !isGenerating && (
          <motion.section
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-3xl mx-auto bg-white dark:bg-slate-900 p-5 sm:p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800"
          >
            {wasRestored && (
              <div className="mb-4 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/50 flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck size={15} className="text-emerald-500 shrink-0" />
                  Session restored & timer resumed from {formatTimer(elapsedSeconds)}.
                </span>
                <button
                  type="button"
                  onClick={() => setWasRestored(false)}
                  className="text-emerald-600 hover:text-emerald-800 font-bold ml-2"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="flex flex-wrap justify-between items-center gap-2 mb-5 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {isDrillSession ? (
                  <Flame className="text-rose-500" size={18} />
                ) : (
                  <Target className="text-slate-400" size={18} />
                )}
                <span className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-widest">
                  Q {currentIndex + 1} / {quiz.length}
                </span>
              </div>

              {/* LIVE TIMER PILL AT TOP */}
              <div className="flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/50 px-3 py-1.5 rounded-lg">
                <Timer className="text-amber-500" size={15} />
                <span className="text-xs sm:text-sm font-black text-amber-700 dark:text-amber-400 tabular-nums">
                  {formatTimer(elapsedSeconds)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-900/30 px-3 py-1.5 rounded-lg">
                  <Award className="text-indigo-500" size={16} />
                  <span className="text-xs sm:text-sm font-bold text-indigo-700 dark:text-indigo-400">
                    {netMarks} / {maxPossibleMarks}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleDiscardQuiz}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title="End & Discard Quiz"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-slate-800 dark:text-white mb-6 leading-snug">
              {quiz[currentIndex].question}
            </h2>

            <div className="flex flex-col gap-3 mb-5">
              {quiz[currentIndex].options.map((option, idx) => {
                const isSelected = selectedAnswer === option;
                const isCorrect = option === quiz[currentIndex].correctAnswer;
                const revealed = Boolean(selectedAnswer || isSkipped);

                let style =
                  'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/20';

                if (revealed) {
                  if (isCorrect)
                    style =
                      'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-300 ring-2 ring-emerald-50 dark:ring-emerald-900/20';
                  else if (isSelected)
                    style =
                      'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-800 dark:text-rose-300';
                  else
                    style =
                      'bg-slate-50 dark:bg-slate-950 border-slate-100 dark:border-slate-800 opacity-50';
                }

                return (
                  <button
                    key={idx}
                    onClick={() => handleAnswer(option)}
                    disabled={revealed}
                    className={`w-full text-left px-5 py-3.5 rounded-xl border-2 transition-all font-semibold text-slate-700 dark:text-slate-200 text-sm sm:text-base ${style}`}
                  >
                    <div className="flex justify-between items-center gap-4">
                      <span>{option}</span>
                      {revealed && isCorrect && (
                        <CheckCircle2 size={20} className="text-emerald-500 shrink-0" />
                      )}
                      {revealed && isSelected && !isCorrect && (
                        <XCircle size={20} className="text-rose-500 shrink-0" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {!selectedAnswer && !isSkipped && negativeMark > 0 && (
              <div className="flex justify-end mb-4">
                <button
                  type="button"
                  onClick={handleSkipQuestion}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <SkipForward size={14} /> Skip Question (Avoid -{negativeMark} penalty)
                </button>
              </div>
            )}

            <AnimatePresence>
              {(selectedAnswer || isSkipped) && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 rounded-xl p-4 mb-6 overflow-hidden"
                >
                  <div className="flex items-start gap-2">
                    <Sparkles className="text-indigo-500 shrink-0 mt-0.5" size={18} />
                    <div>
                      <h4 className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider mb-1">
                        {isSkipped ? 'Skipped · Explanation' : 'Explanation'}
                      </h4>
                      <p className="text-sm text-indigo-900 dark:text-indigo-200 leading-relaxed font-medium">
                        {quiz[currentIndex].explanation}
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {(selectedAnswer || isSkipped) && (
              <motion.button
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={nextQuestion}
                className="w-full bg-slate-800 hover:bg-slate-900 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold py-3.5 rounded-xl transition-all shadow-md text-base flex items-center justify-center gap-2 group"
              >
                {currentIndex < quiz.length - 1 ? 'Next Question' : 'Finish Assessment'}
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </motion.button>
            )}
          </motion.section>
        )}

        {/* 5. RESULTS SCREEN */}
        {isFinished && quiz && (
          <motion.section
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-lg mx-auto bg-white dark:bg-slate-900 p-6 sm:p-10 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 text-center"
          >
            <div className="mb-5 relative w-32 h-32 mx-auto flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90 absolute inset-0">
                <circle
                  cx="64"
                  cy="64"
                  r="60"
                  stroke="currentColor"
                  strokeWidth="8"
                  fill="transparent"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="64"
                  cy="64"
                  r="60"
                  stroke="currentColor"
                  strokeWidth="8"
                  fill="transparent"
                  strokeDasharray="377"
                  strokeDashoffset={377 - 377 * (correctCount / quiz.length)}
                  className={`${getScoreColor((correctCount / quiz.length) * 100)} transition-all duration-1000 ease-out`}
                />
              </svg>
              <div className="relative z-10 flex flex-col items-center">
                <span
                  className={`text-3xl font-bold ${getScoreColor((correctCount / quiz.length) * 100)}`}
                >
                  {Math.round((correctCount / quiz.length) * 100)}%
                </span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Accuracy
                </span>
              </div>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold text-slate-800 dark:text-white mb-1">
              Assessment Complete
            </h2>
            <p className="text-slate-500 font-medium mb-6 text-sm sm:text-base">
              Net Score:{' '}
              <span className="font-black text-indigo-600 dark:text-indigo-400">
                {netMarks} / {maxPossibleMarks}
              </span>{' '}
              · Time:{' '}
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {formatTimer(finalDurationSeconds)}
              </span>
            </p>

            <div className="grid grid-cols-3 gap-2.5 mb-8 text-center">
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40">
                <p className="text-[10px] font-bold text-emerald-600 uppercase">Correct</p>
                <p className="text-lg font-black text-emerald-700 dark:text-emerald-400">
                  {correctCount}
                </p>
                <p className="text-[10px] font-semibold text-emerald-600/80">
                  +{(correctCount * positiveMark).toFixed(2)}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/40">
                <p className="text-[10px] font-bold text-rose-600 uppercase">Incorrect</p>
                <p className="text-lg font-black text-rose-700 dark:text-rose-400">
                  {wrongCount}
                </p>
                <p className="text-[10px] font-semibold text-rose-600/80">
                  -{(wrongCount * negativeMark).toFixed(2)}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Skipped</p>
                <p className="text-lg font-black text-slate-700 dark:text-slate-300">
                  {skippedCount}
                </p>
                <p className="text-[10px] font-semibold text-slate-400">0.00</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full">
              <button
                onClick={handleDiscardQuiz}
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <RefreshCw size={18} /> New Quiz
              </button>
              <Link
                href="/analysis"
                className="flex-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <PieChart size={18} /> Deep Analysis
              </Link>
            </div>
          </motion.section>
        )}
      </div>

      {/* BOTTOM HELP BUTTON */}
      <footer className="mt-12 pt-6 border-t border-slate-200/60 dark:border-slate-800/60 flex justify-center">
        <button
          type="button"
          onClick={() => setIsHelpModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-indigo-300 transition-all"
        >
          <HelpCircle size={15} className="text-indigo-500" />
          Quiz Help & Free API Key Setup Guide
        </button>
      </footer>

      {/* PERSONAL GEMINI API KEY MODAL */}
      <AnimatePresence>
        {isKeyModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsKeyModalOpen(false)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-5"
            >
              <button
                onClick={() => setIsKeyModalOpen(false)}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
              >
                <X size={20} />
              </button>

              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Key size={22} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                    Personal Gemini API Key
                  </h2>
                  <p className="text-xs text-slate-500">
                    Stored locally in your browser & prioritized first.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveApiKey} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    API Key (Google AI Studio)
                  </label>
                  <input
                    type="password"
                    placeholder="AIzaSy..."
                    value={tempApiKey}
                    onChange={(e) => setTempApiKey(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white text-sm font-mono"
                  />
                  <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                    Need a key?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setIsKeyModalOpen(false);
                        setIsHelpModalOpen(true);
                      }}
                      className="text-indigo-500 underline font-semibold"
                    >
                      View step-by-step instructions
                    </button>
                    . If your key fails, Lume will ask before switching to the shared key.
                  </p>
                </div>

                <div className="flex gap-2 pt-2">
                  {userApiKey && (
                    <button
                      type="button"
                      onClick={handleRemoveApiKey}
                      className="px-3.5 py-2.5 rounded-xl font-bold text-xs text-rose-600 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 size={15} /> Remove
                    </button>
                  )}
                  <button
                    type="submit"
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-sm flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                  >
                    <Check size={16} /> Save Key
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* USER KEY FAILED -> PRESET FALLBACK POPUP */}
      <AnimatePresence>
        {fallbackModal?.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setFallbackModal(null)}
              className="absolute inset-0 bg-slate-900/55 backdrop-blur-sm"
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
                    Personal API Key Failed
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {fallbackModal.errorMessage}
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
                  Would you like to generate this quiz using Lume&apos;s built-in shared API key instead?
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setFallbackModal(null);
                    setIsKeyModalOpen(true);
                  }}
                  className="px-4 py-3 rounded-xl font-bold text-xs text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
                >
                  Edit My Key
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runQuizGeneration(
                      fallbackModal.pendingTopic,
                      fallbackModal.pendingTitle,
                      fallbackModal.pendingFile,
                      fallbackModal.pendingCount,
                      fallbackModal.pendingExamStyle,
                      true
                    )
                  }
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Sparkles size={16} /> Use Default API
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* STEP-BY-STEP HELP & TROUBLESHOOTING MODAL */}
      <AnimatePresence>
        {isHelpModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsHelpModalOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-lg max-h-[88vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-6"
            >
              <button
                onClick={() => setIsHelpModalOpen(false)}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
              >
                <X size={20} />
              </button>

              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <HelpCircle size={24} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800 dark:text-white">
                    Quiz Help & API Key Guide
                  </h2>
                  <p className="text-xs text-slate-500">
                    Fix generation errors or set up your free unlimited personal key.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  1. What to do if Quiz Generation Fails
                </h3>
                <div className="bg-slate-50 dark:bg-slate-950/70 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  <p>
                    <strong className="text-slate-800 dark:text-white">• Shared Limit Reached:</strong>{' '}
                    Lume&apos;s default key is shared across users. Wait 60 seconds or add your own free key below to bypass shared limits.
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-white">• Large or Scanned PDFs:</strong>{' '}
                    Ensure your PDF is under <strong>20 MB</strong> and contains selectable text (pure image-scanned PDFs may return empty responses).
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-white">• High Question Counts:</strong>{' '}
                    If generating 20+ questions times out, try generating 10 questions at a time.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  2. How to Get Your Free Gemini API Key (60 Seconds)
                </h3>
                <ol className="bg-indigo-50/50 dark:bg-indigo-950/20 rounded-2xl p-4 border border-indigo-100 dark:border-indigo-900/40 space-y-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  <li className="flex gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Open{' '}
                      <a
                        href="https://aistudio.google.com/app/apikey"
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 dark:text-indigo-400 font-bold underline inline-flex items-center gap-1"
                      >
                        Google AI Studio <ExternalLink size={12} />
                      </a>{' '}
                      and sign in with any standard Google account (no credit card required).
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Click the blue <strong>&ldquo;Create API key&rdquo;</strong> button at the top right and select any project (or create a new one).
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Copy the generated key (starts with <code className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 font-mono text-xs">AIzaSy...</code>).
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      4
                    </span>
                    <span>
                      Click <strong>&ldquo;Add My API Key Now&rdquo;</strong> below and paste it in. It stays saved locally on your device.
                    </span>
                  </li>
                </ol>
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setIsHelpModalOpen(false)}
                  className="px-4 py-3 rounded-xl font-bold text-xs text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsHelpModalOpen(false);
                    setTempApiKey(userApiKey);
                    setIsKeyModalOpen(true);
                  }}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Key size={16} /> Add My API Key Now
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </main>
  );
}