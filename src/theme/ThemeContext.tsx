import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeId = 'obsidian' | 'light' | 'emerald' | 'royal';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  isDark: boolean;
  swatchBg: string;
  swatchAccent: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'obsidian',
    name: 'Solis Obsidian',
    description: 'Deep navy & warm gold (default)',
    isDark: true,
    swatchBg: '#080B14',
    swatchAccent: '#F5C451',
  },
  {
    id: 'light',
    name: 'High-Contrast Light',
    description: 'Crisp daylight surfaces & dark ink',
    isDark: false,
    swatchBg: '#F1F5F9',
    swatchAccent: '#854D0E',
  },
  {
    id: 'emerald',
    name: 'Emerald Terminal',
    description: 'Forest slate & mint accents',
    isDark: true,
    swatchBg: '#050F0C',
    swatchAccent: '#10B981',
  },
  {
    id: 'royal',
    name: 'Royal Cobalt',
    description: 'Indigo night & electric cyan',
    isDark: true,
    swatchBg: '#070914',
    swatchAccent: '#38BDF8',
  },
];

const THEME_STORAGE_KEY = 'solis_vault_theme_v1';

interface ThemeContextValue {
  theme: ThemeId;
  isDark: boolean;
  setTheme: (theme: ThemeId) => void;
  toggleLightDark: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'obsidian',
  isDark: true,
  setTheme: () => {},
  toggleLightDark: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
      if (saved && THEME_OPTIONS.some((t) => t.id === saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'obsidian';
  });

  const activeOption = THEME_OPTIONS.find((t) => t.id === theme) || THEME_OPTIONS[0];

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (activeOption.isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme, activeOption.isDark]);

  const setTheme = (next: ThemeId) => setThemeState(next);
  const toggleLightDark = () =>
    setThemeState((prev) => (prev === 'light' ? 'obsidian' : 'light'));

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: activeOption.isDark,
        setTheme,
        toggleLightDark,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
