import { useEffect, useRef, useState } from 'react';

export type TweenDirection = 'up' | 'down' | 'none';

export interface UseNumberTweenOptions {
  durationMs?: number;
  animateOnMount?: boolean;
  flashMs?: number;
}

export interface NumberTweenResult {
  value: number;
  direction: TweenDirection;
  isAnimating: boolean;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useNumberTween(
  target: number,
  options: UseNumberTweenOptions = {}
): NumberTweenResult {
  const { durationMs = 650, animateOnMount = false, flashMs = 900 } = options;
  const safeTarget = Number.isFinite(target) ? target : 0;

  const [displayValue, setDisplayValue] = useState<number>(() =>
    animateOnMount && !prefersReducedMotion() && safeTarget !== 0 ? 0 : safeTarget
  );
  const [direction, setDirection] = useState<TweenDirection>('none');
  const [isAnimating, setIsAnimating] = useState(false);

  const currentRef = useRef<number>(displayValue);
  const rafRef = useRef<number | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    const isInitialMount = !mountedRef.current;
    mountedRef.current = true;

    const from = currentRef.current;
    const delta = safeTarget - from;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (Math.abs(delta) < 1e-6) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      setIsAnimating(false);
      return;
    }

    if (prefersReducedMotion()) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      setIsAnimating(false);
      setDirection('none');
      return;
    }

    if (!isInitialMount) {
      if (flashTimerRef.current !== null) {
        clearTimeout(flashTimerRef.current);
      }
      setDirection(delta > 0 ? 'up' : 'down');
      flashTimerRef.current = setTimeout(() => {
        setDirection('none');
        flashTimerRef.current = null;
      }, flashMs);
    }

    const startTime = performance.now();
    setIsAnimating(true);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = durationMs <= 0 ? 1 : Math.min(1, elapsed / durationMs);
      const eased = easeOutCubic(progress);
      const next = progress >= 1 ? safeTarget : from + delta * eased;

      currentRef.current = next;
      setDisplayValue(next);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        setIsAnimating(false);
      }
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [safeTarget, durationMs, flashMs]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (flashTimerRef.current !== null) {
        clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  return { value: displayValue, direction, isAnimating };
}
