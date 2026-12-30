import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Home,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { MATERIALS } from '../game/MaterialRegistry';
import type { ParkourHudState } from '../game/ParkourTypes';

interface ParkourHudProps {
  parkour: ParkourHudState;
  onRetry: () => void;
  onAbandonToMenu: () => void;
  onToggleAutoRetry: (enabled: boolean) => void;
  onMobileMove: (dir: -1 | 1) => void;
  onMobileJump: () => void;
  onMobileJumpRelease: () => void;
}

export function ParkourHud({
  parkour,
  onRetry,
  onAbandonToMenu,
  onToggleAutoRetry,
  onMobileMove,
  onMobileJump,
  onMobileJumpRelease,
}: ParkourHudProps) {
  const mat = MATERIALS[parkour.currentMaterial];

  return (
    <>
      {/* TOP-CENTER PARKOUR PROGRESS & BIOME INDICATOR */}
      {(parkour.active || parkour.approaching) && !parkour.failed && (
        <div className="pointer-events-none fixed left-1/2 top-3 sm:top-4 z-15 -translate-x-1/2 flex flex-col items-center gap-1">
          <div className="flex items-center gap-2 rounded-xl bg-slate-950/86 px-3.5 py-1.5 border border-cyan-300/28 text-white shadow-lg">
            <span className="font-display text-[11px] sm:text-xs font-extrabold tracking-wide text-cyan-300 uppercase">
              {parkour.approaching ? 'Chasm Ahead' : parkour.variationLabel}
            </span>
            <span aria-hidden="true" className="text-slate-500 text-xs">·</span>
            <span className="font-mono-num text-[10px] font-bold tracking-wide text-emerald-300">ENDLESS #{parkour.chasmIndex}</span>
            <span aria-hidden="true" className="text-slate-500 text-xs">·</span>
            <span className="text-[11px] font-semibold text-slate-200">{parkour.biomeName}</span>
            <span aria-hidden="true" className="text-slate-500 text-xs">·</span>
            <span className="font-mono-num text-[11px] font-bold text-amber-300">T{parkour.difficulty}</span>
          </div>

          {parkour.active && (
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-36 sm:w-48 overflow-hidden rounded-full bg-slate-950/75 border border-white/15">
                <div
                  className="h-full rounded-full transition-all duration-100"
                  style={{
                    width: `${Math.round(Math.max(4, parkour.progress * 100))}%`,
                    background: 'linear-gradient(90deg, #22d3ee, #34d399)',
                  }}
                />
              </div>
              <span className="font-mono-num text-[10px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                {parkour.platformsLanded}/{parkour.totalSteps}
              </span>
            </div>
          )}

          {/* Compact surface physics badge + checkpoint + retry count */}
          {parkour.active && (
            <div className="flex items-center gap-2 text-[10px] font-semibold text-slate-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/78 px-2 py-0.5 border border-white/10">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: mat.baseColor }} />
                <span>{parkour.materialTrait}</span>
              </span>
              {parkour.checkpointSaved && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-950/82 px-1.5 py-0.5 border border-emerald-400/35 text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  <span>Saved</span>
                </span>
              )}
              {parkour.retryCount > 0 && (
                <span className="font-mono-num rounded-md bg-slate-950/78 px-1.5 py-0.5 border border-white/10 text-amber-200">
                  Retry {parkour.retryCount}
                </span>
              )}
            </div>
          )}

          {/* Disappearing stone urgency indicator */}
          {parkour.platformWarning && (
            <div className="flex items-center gap-1 rounded-md bg-red-600/92 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
              <AlertTriangle className="h-3 w-3" />
              <span>Jump!</span>
            </div>
          )}
        </div>
      )}

      {/* CHASM CLEARED CELEBRATION BANNER */}
      {parkour.cleared && !parkour.failed && (
        <div className="pointer-events-none fixed left-1/2 top-[15%] z-20 -translate-x-1/2 text-center">
          <div className="modal-enter inline-flex items-center gap-2 rounded-2xl bg-slate-950/90 border border-emerald-400/45 px-5 py-2.5 text-emerald-300 shadow-xl">
            <CheckCircle2 className="h-5 w-5" />
            <div className="text-left">
              <div className="font-display text-sm sm:text-base font-extrabold tracking-wide uppercase">
                Chasm Cleared
              </div>
              <div className="font-mono-num text-[11px] font-bold text-amber-300">
                +{parkour.clearedBonusScore} pts · +{parkour.clearedBonusTokens} tokens
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CHASM FAILED — INSTANT CHECKPOINT RETRY OVERLAY (NEVER WIPES FULL RUN!) */}
      {parkour.failed && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4">
          <div className="modal-enter w-full max-w-xs rounded-2xl bg-slate-900 border border-cyan-300/25 p-6 text-center text-white shadow-2xl">
            <div className="font-display text-2xl font-extrabold text-rose-400 tracking-wide">
              Chasm Failed
            </div>
            <p className="mt-1 text-xs text-slate-300">
              {parkour.variationLabel} · {parkour.biomeName}
            </p>
            <div className="mt-3 flex items-center justify-center gap-3 text-[11px] font-mono-num text-slate-300">
              <span>Chasm #{parkour.chasmIndex}</span>
              <span>·</span>
              <span>Tier {parkour.difficulty}</span>
              <span>·</span>
              <span className="text-cyan-300">Retry {parkour.retryCount}</span>
            </div>

            <button
              onClick={onRetry}
              className="btn-tactile mt-5 w-full flex items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3.5 font-display text-base font-extrabold text-slate-950 shadow-[0_4px_0_rgba(8,145,178,0.6)] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Retry</span>
            </button>

            <label className="mt-3 flex items-center justify-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={parkour.autoRetry}
                onChange={(e) => onToggleAutoRetry(e.target.checked)}
                className="h-3.5 w-3.5 accent-cyan-400 cursor-pointer"
              />
              <span>Auto-retry after fall</span>
            </label>

            <button
              onClick={onAbandonToMenu}
              className="btn-tactile mt-3 w-full flex items-center justify-center gap-1.5 rounded-xl bg-white/8 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Main Menu</span>
            </button>

            <p className="mt-3 text-[10px] text-slate-500">
              Press Space / R for instant retry · Unlimited attempts
            </p>
          </div>
        </div>
      )}

      {/* RESPONSIVE MOBILE TOUCH CONTROLS (compact corner buttons, shown on touch/narrow viewports) */}
      {!parkour.failed && (
        <div className="pointer-events-none fixed bottom-4 left-4 right-4 z-15 flex items-end justify-between sm:hidden">
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Move left"
              onPointerDown={(e) => {
                e.preventDefault();
                onMobileMove(-1);
              }}
              className="btn-tactile flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950/78 text-white border border-white/18 active:bg-slate-800"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Move right"
              onPointerDown={(e) => {
                e.preventDefault();
                onMobileMove(1);
              }}
              className="btn-tactile flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950/78 text-white border border-white/18 active:bg-slate-800"
            >
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>

          <button
            type="button"
            aria-label="Jump"
            onPointerDown={(e) => {
              e.preventDefault();
              onMobileJump();
            }}
            onPointerUp={() => onMobileJumpRelease()}
            onPointerCancel={() => onMobileJumpRelease()}
            onPointerLeave={() => onMobileJumpRelease()}
            className="pointer-events-auto btn-tactile flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-400/90 text-slate-950 border-2 border-white/40 shadow-lg active:bg-cyan-300"
          >
            <ArrowUp className="h-6 w-6 stroke-[2.8]" />
          </button>
        </div>
      )}
    </>
  );
}
