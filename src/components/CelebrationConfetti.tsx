import React, { useEffect, useRef } from 'react';
import { Award, CheckCircle2, Sparkles } from 'lucide-react';
import { VipTierId } from '../utils/vipMilestones';

export interface CelebrationEvent {
  id: number;
  kind: 'activation' | 'vip';
  vipTier?: VipTierId;
  title: string;
  subtitle: string;
}

interface CelebrationConfettiProps {
  event: CelebrationEvent | null;
  onComplete: () => void;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tilt: number;
  tiltSpeed: number;
  shape: 'rect' | 'circle' | 'diamond';
  alpha: number;
}

const PALETTES: Record<'activation' | VipTierId, string[]> = {
  activation: ['#F5C451', '#10B981', '#38BDF8', '#34D399', '#FDE68A', '#F8FAFC'],
  bronze: ['#D97706', '#FBBF24', '#F59E0B', '#B45309', '#FEF3C7'],
  silver: ['#E2E8F0', '#94A3B8', '#CBD5E1', '#38BDF8', '#F8FAFC'],
  gold: ['#F5C451', '#FDE68A', '#EAB308', '#CA8A04', '#FFFBEB'],
  diamond: ['#38BDF8', '#BAE6FD', '#0284C7', '#7DD3FC', '#A5F3FC', '#F8FAFC'],
};

export const CelebrationConfetti: React.FC<CelebrationConfettiProps> = ({
  event,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!event) return;

    const finishTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 3600);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      return () => window.clearTimeout(finishTimer);
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => window.clearTimeout(finishTimer);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return () => window.clearTimeout(finishTimer);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const paletteKey = event.kind === 'vip' && event.vipTier ? event.vipTier : 'activation';
    const colors = PALETTES[paletteKey];
    const shapes: ConfettiParticle['shape'][] = ['rect', 'rect', 'diamond', 'circle'];
    const width = window.innerWidth;
    const height = window.innerHeight;

    const particles: ConfettiParticle[] = Array.from({ length: 120 }, (_, idx) => {
      const fromLeft = idx % 3 === 0;
      const fromRight = idx % 3 === 1;
      const originX = fromLeft
        ? width * 0.16
        : fromRight
        ? width * 0.84
        : width * (0.3 + Math.random() * 0.4);
      const originY = fromLeft || fromRight ? height * 0.34 : height * 0.14;

      const angle = fromLeft
        ? -Math.PI * (0.15 + Math.random() * 0.32)
        : fromRight
        ? -Math.PI * (0.53 + Math.random() * 0.32)
        : Math.PI * (0.35 + Math.random() * 0.3);
      const speed = fromLeft || fromRight ? 7 + Math.random() * 8 : 3 + Math.random() * 5;

      return {
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 2.2,
        vy: Math.sin(angle) * speed - (fromLeft || fromRight ? 2 : 0),
        size: 6 + Math.random() * 6,
        aspect: 0.48 + Math.random() * 0.45,
        color: colors[idx % colors.length],
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.18,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: 0.08 + Math.random() * 0.12,
        shape: shapes[idx % shapes.length],
        alpha: 1,
      };
    });

    const startTime = performance.now();
    const durationMs = 3300;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      let aliveCount = 0;
      for (const p of particles) {
        p.vx *= 0.988;
        p.vy = p.vy * 0.988 + 0.24;
        p.x += p.vx + Math.sin(p.tilt) * 0.55;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.tilt += p.tiltSpeed;

        if (progress > 0.65) {
          p.alpha = Math.max(0, 1 - (progress - 0.65) / 0.35);
        }

        if (p.alpha <= 0.01 || p.y > window.innerHeight + 40) continue;
        aliveCount += 1;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(Math.cos(p.tilt), 1);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'diamond') {
          const r = p.size * 0.55;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.75, 0);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.75, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          const w = p.size;
          const h = p.size * p.aspect;
          ctx.fillRect(-w / 2, -h / 2, w, h);
        }

        ctx.restore();
      }

      if (elapsed < durationMs && aliveCount > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(finishTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [event]);

  if (!event) return null;

  const isVip = event.kind === 'vip';

  return (
    <div
      className="fixed inset-0 z-[90] pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
        aria-hidden="true"
      />

      <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[91] px-4 w-full max-w-md flex justify-center">
        <div className="sv-check-pop pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl bg-[var(--sv-surface)]/95 backdrop-blur-md border border-[var(--sv-accent-border)] shadow-2xl">
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
              isVip
                ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-accent-text)]'
                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {isVip ? <Award className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--sv-text-primary)]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--sv-accent-text)] shrink-0" />
              <span className="truncate">{event.title}</span>
            </div>
            <p className="text-[11px] text-[var(--sv-text-muted)] mt-0.5 truncate">
              {event.subtitle}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
