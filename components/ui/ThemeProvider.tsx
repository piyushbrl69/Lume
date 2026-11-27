"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';

// Expanded Theme Types (8 Total)
export type Theme =
  | 'light'
  | 'sepia'
  | 'matcha'
  | 'dark'
  | 'midnight'
  | 'forest'
  | 'nord'
  | 'rosewood';

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const DARK_THEMES: Theme[] = ['dark', 'midnight', 'forest', 'nord', 'rosewood'];

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setMounted(true);
      const storedTheme = localStorage.getItem('theme') as Theme | null;
      const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

      if (storedTheme) {
        setThemeState(storedTheme);
      } else if (systemPrefersDark) {
        setThemeState('dark');
      }
    });

    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const root = window.document.documentElement;

    // Set the data-theme attribute for CSS variable overrides
    root.setAttribute('data-theme', theme);

    // Apply Tailwind's base dark class for all dark-palette themes
    if (DARK_THEMES.includes(theme)) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    localStorage.setItem('theme', theme);
  }, [theme, mounted]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme: setThemeState }}>
      <div style={{ visibility: mounted ? 'visible' : 'hidden' }}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
};