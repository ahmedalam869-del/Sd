import React, { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, Sun } from 'lucide-react';
import { THEME_OPTIONS, useTheme } from '../theme/ThemeContext';

export const ThemeSwitcher: React.FC = () => {
  const { theme, isDark, setTheme, toggleLightDark } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentOption = THEME_OPTIONS.find((t) => t.id === theme) || THEME_OPTIONS[0];

  return (
    <div className="relative flex items-center gap-1.5 shrink-0" ref={containerRef}>
      {/* Quick High-Contrast Light / Dark Toggle */}
      <button
        type="button"
        onClick={toggleLightDark}
        title={isDark ? 'Switch to High-Contrast Light Mode' : 'Switch to Dark Mode'}
        aria-label={isDark ? 'Switch to High-Contrast Light Mode' : 'Switch to Dark Mode'}
        className="p-2 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] hover:border-[var(--sv-border-strong)] text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] transition-colors cursor-pointer"
      >
        {isDark ? <Sun className="w-4 h-4 text-[var(--sv-accent-text)]" /> : <Moon className="w-4 h-4" />}
      </button>

      {/* Theme Palette Menu Trigger */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] hover:border-[var(--sv-border-strong)] text-xs font-medium text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] transition-colors whitespace-nowrap cursor-pointer"
      >
        <Palette className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
        <span>{currentOption.name}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-64 rounded-xl bg-[var(--sv-surface)] border border-[var(--sv-border)] shadow-2xl p-1.5 z-50"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-semibold tracking-wider uppercase text-[var(--sv-text-muted)]">
            Display Theme
          </div>
          {THEME_OPTIONS.map((opt) => {
            const active = opt.id === theme;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setTheme(opt.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--sv-accent-soft)] text-[var(--sv-accent-text)]'
                    : 'text-[var(--sv-text-secondary)] hover:bg-[var(--sv-surface-elevated)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-5 h-5 rounded-md border border-slate-400/40 flex items-center justify-center shrink-0"
                    style={{ backgroundColor: opt.swatchBg }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: opt.swatchAccent }}
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{opt.name}</div>
                    <div className="text-[10px] text-[var(--sv-text-muted)] truncate">
                      {opt.description}
                    </div>
                  </div>
                </div>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
