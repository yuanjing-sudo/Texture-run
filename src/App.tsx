import { useEffect, useRef, useState } from 'react';
import {
  Award,
  Coins,
  FlaskConical,
  Home,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CharactersModal, CollectionModal, SettingsModal } from './components/Modals';
import { ParkourHud } from './components/ParkourHud';
import { TextureLabOverlay } from './components/TextureLabOverlay';
import { TitleLockup } from './components/TitleLockup';
import { GameEngine } from './game/GameEngine';
import { MATERIALS, WORLD_THEMES } from './game/MaterialRegistry';
import { INITIAL_PARKOUR_HUD } from './game/ParkourTypes';
import { createDefaultSave } from './game/SaveManager';
import type { GameSnapshot, LabConfig, SaveData } from './game/types';

type ActiveModal = 'none' | 'characters' | 'collection' | 'settings';

const INITIAL_SNAPSHOT: GameSnapshot = {
  mode: 'menu',
  score: 0,
  distance: 0,
  speed: 14.5,
  combo: 0,
  multiplier: 1,
  textureStreak: 0,
  tokensRun: 0,
  currentMaterial: 'sand',
  currentWorld: 'rainbow_dunes',
  goldenRushCharge: 0,
  goldenRushActive: false,
  goldenRushTimeLeft: 0,
  bubblesPoppedRun: 0,
  toasts: [],
  runSummary: null,
  muted: false,
  labReactionLabel: 'Tap or drag the surface',
  labActiveComboId: null,
  labLastImpact: 0,
  fps: 60,
  parkour: INITIAL_PARKOUR_HUD,
  hasSavedCheckpoint: false,
};

export function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [snapshot, setSnapshot] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [saveData, setSaveData] = useState<SaveData>(() => createDefaultSave());
  const [labConfig, setLabConfig] = useState<LabConfig>({
    materialA: 'slime',
    materialB: null,
    colorTint: MATERIALS.slime.baseColor,
    elasticity: MATERIALS.slime.properties.elasticity,
    softness: MATERIALS.slime.properties.compressionStrength,
    recoverySpeed: MATERIALS.slime.properties.recoverySpeed,
    impactIntensity: 1.0,
    particleIntensity: 1.2,
    autoWalk: false,
  });
  const [modal, setModal] = useState<ActiveModal>('none');

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new GameEngine(
      mount,
      (snap) => setSnapshot(snap),
      (data) => setSaveData(data)
    );
    engineRef.current = engine;
    setSaveData({ ...engine.progression.data });
    setLabConfig(engine.getLabConfig());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const updateLab = (partial: Partial<LabConfig>) => {
    engineRef.current?.applyLabConfig(partial);
    if (engineRef.current) setLabConfig(engineRef.current.getLabConfig());
  };

  const activeMat = MATERIALS[snapshot.currentMaterial];
  const activeWorld = WORLD_THEMES[snapshot.currentWorld];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-900">
      {/* Isolated WebGL canvas mount — never re-rendered by HUD updates */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* TITLE SCREEN */}
      {snapshot.mode === 'menu' && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-10">
          {/* Top-right quiet utility bar */}
          <div className="flex items-start justify-end gap-2">
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl bg-slate-900/82 px-3 py-2 text-xs font-mono-num font-bold text-amber-300 border border-white/12">
              <Coins className="h-3.5 w-3.5" />
              <span>{saveData.tokens}</span>
            </div>
            <button
              onClick={() => engineRef.current?.toggleMute()}
              aria-label="Toggle sound"
              className="pointer-events-auto btn-tactile rounded-xl bg-slate-900/82 p-2 text-white border border-white/12 cursor-pointer"
            >
              {snapshot.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          {/* Left-anchored title lockup & primary Play action leaving the live 3D runner unobstructed */}
          <div className="max-w-md space-y-5 mb-2">
            <TitleLockup />

            <div className="pointer-events-auto flex flex-wrap items-center gap-3">
              <button
                onClick={() => { engineRef.current?.startGame(); engineRef.current?.audio.playUiCue('confirm'); }}
                className="btn-tactile flex items-center gap-2.5 rounded-2xl bg-slate-950 px-8 py-3.5 font-display text-lg font-extrabold text-amber-300 border-2 border-amber-300 shadow-[0_6px_0_rgba(15,23,42,0.55)] cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Play</span>
              </button>

              {snapshot.hasSavedCheckpoint && (
                <button
                  onClick={() => { engineRef.current?.resumeSavedCheckpoint(); engineRef.current?.audio.playUiCue('confirm'); }}
                  className="btn-tactile flex items-center gap-2 rounded-2xl bg-cyan-400 px-5 py-3.5 font-display text-sm font-extrabold text-slate-950 border-2 border-slate-900 shadow-[0_4px_0_rgba(15,23,42,0.35)] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Resume Chasm</span>
                </button>
              )}

              <button
                onClick={() => { engineRef.current?.openLab(); engineRef.current?.audio.playUiCue('click'); }}
                className="btn-tactile flex items-center gap-2 rounded-2xl bg-white/94 px-5 py-3.5 font-display text-sm font-bold text-slate-950 border-2 border-slate-900 shadow-[0_4px_0_rgba(15,23,42,0.3)] cursor-pointer"
              >
                <FlaskConical className="h-4 w-4" />
                <span>Texture Lab</span>
              </button>
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <button
                onClick={() => { engineRef.current?.audio.unlock(); engineRef.current?.audio.playUiCue('click'); setModal('characters'); }}
                className="btn-tactile flex items-center gap-1.5 rounded-xl bg-slate-900/82 px-3.5 py-2 text-xs font-semibold text-white border border-white/15 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Characters</span>
              </button>
              <button
                onClick={() => { engineRef.current?.audio.unlock(); engineRef.current?.audio.playUiCue('click'); setModal('collection'); }}
                className="btn-tactile flex items-center gap-1.5 rounded-xl bg-slate-900/82 px-3.5 py-2 text-xs font-semibold text-white border border-white/15 cursor-pointer"
              >
                <Award className="h-3.5 w-3.5" />
                <span>Collection</span>
              </button>
              <button
                onClick={() => { engineRef.current?.audio.unlock(); engineRef.current?.audio.playUiCue('click'); setModal('settings'); }}
                className="btn-tactile flex items-center gap-1.5 rounded-xl bg-slate-900/82 px-3.5 py-2 text-xs font-semibold text-white border border-white/15 cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Settings</span>
              </button>
            </div>
          </div>

          {/* Flat control hint line */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-900/85 drop-shadow-[0_1px_0_rgba(255,255,255,0.6)]">
            <span>A/D or Swipe Move · Space Jump · S Slide · Esc Pause</span>
            {saveData.bestScore > 0 && (
              <span className="font-mono-num">Best {saveData.bestScore.toLocaleString()}</span>
            )}
          </div>
        </div>
      )}

      {/* GAMEPLAY HUD (unobtrusive perimeter layout, >88% clear viewport) */}
      {(snapshot.mode === 'playing' || snapshot.mode === 'paused') && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            {/* Score & Distance Cluster */}
            <div className="rounded-2xl bg-slate-950/82 px-4 py-2.5 text-white border border-white/12 shadow-lg">
              <div className="font-mono-num text-2xl sm:text-3xl font-bold leading-none tracking-tight">
                {snapshot.score.toLocaleString()}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px] font-mono-num text-slate-300">
                <span>{snapshot.distance}m</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300 font-bold">×{snapshot.multiplier}</span>
                {snapshot.textureStreak > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{snapshot.textureStreak} tex</span>
                  </>
                )}
              </div>
            </div>

            {/* Right Controls & Run Tokens */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl bg-slate-950/82 px-3 py-2 text-xs font-mono-num font-bold text-amber-300 border border-white/12">
                <Coins className="h-3.5 w-3.5" />
                <span>{snapshot.tokensRun}</span>
              </div>
              <button
                onClick={() => engineRef.current?.toggleMute()}
                aria-label="Toggle sound"
                className="pointer-events-auto btn-tactile rounded-xl bg-slate-950/82 p-2.5 text-white border border-white/12 cursor-pointer"
              >
                {snapshot.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                onClick={() => { engineRef.current?.audio.playUiCue('click'); engineRef.current?.pauseGame(); }}
                aria-label="Pause"
                className="pointer-events-auto btn-tactile rounded-xl bg-slate-950/82 p-2.5 text-white border border-white/12 cursor-pointer"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Floating ephemeral reward toasts */}
          <div className="pointer-events-none fixed left-1/2 top-[22%] z-20 w-full max-w-xs">
            {snapshot.toasts.map((t) => (
              <div key={t.id} className="toast-pop absolute left-1/2 text-center whitespace-nowrap">
                <div
                  className="font-display text-lg sm:text-xl font-extrabold drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]"
                  style={{ color: t.color }}
                >
                  {t.text}
                </div>
                {t.subtext && (
                  <div className="text-[11px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                    {t.subtext}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Bottom compact material readout + Golden Rush bar */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-2 rounded-xl bg-slate-950/82 px-3.5 py-1.5 border border-white/12 text-white">
              <span
                className="h-3 w-3 rounded-full border border-white/40"
                style={{ backgroundColor: activeMat.baseColor }}
              />
              <span className="font-display text-xs font-bold">{activeMat.name}</span>
              <span aria-hidden="true" className="text-slate-500 text-xs">·</span>
              <span className="text-[11px] text-slate-300">{activeWorld.name}</span>
            </div>
            <div className="h-2 w-44 sm:w-56 overflow-hidden rounded-full bg-slate-950/75 border border-white/15">
              <div
                className="h-full transition-all duration-100 rounded-full"
                style={{
                  width: `${Math.round(snapshot.goldenRushCharge * 100)}%`,
                  background: snapshot.goldenRushActive
                    ? 'linear-gradient(90deg, #fde047, #fb923c)'
                    : '#fde047',
                }}
              />
            </div>
            {snapshot.goldenRushActive && (
              <div className="flex items-center gap-1 text-[11px] font-bold text-amber-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                <Sparkles className="h-3 w-3" />
                <span>Golden Rush Active</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHASM PARKOUR HUD, RETRY MODAL & MOBILE CONTROLS */}
      {snapshot.mode === 'playing' && (
        <ParkourHud
          parkour={snapshot.parkour}
          onRetry={() => engineRef.current?.retryChasm()}
          onAbandonToMenu={() => engineRef.current?.returnToMenu()}
          onToggleAutoRetry={(enabled) => engineRef.current?.setAutoRetry(enabled)}
          onMobileMove={(dir) => engineRef.current?.mobileMove(dir)}
          onMobileJump={() => engineRef.current?.mobileJump()}
          onMobileJumpRelease={() => engineRef.current?.mobileJumpRelease()}
        />
      )}

      {/* PAUSE MODAL */}
      {snapshot.mode === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="modal-enter w-full max-w-xs rounded-2xl bg-slate-900 border border-white/14 p-6 text-center text-white shadow-2xl">
            <h2 className="font-display text-2xl font-extrabold mb-1">Paused</h2>
            <p className="text-xs text-slate-400 font-mono-num mb-5">
              {snapshot.score.toLocaleString()} pts · {snapshot.distance}m
            </p>
            <div className="space-y-2.5">
              <button
                onClick={() => { engineRef.current?.resumeGame(); engineRef.current?.audio.playUiCue('confirm'); }}
                className="btn-tactile w-full flex items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-bold text-slate-950 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                onClick={() => { engineRef.current?.startGame(); engineRef.current?.audio.playUiCue('confirm'); }}
                className="btn-tactile w-full flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
              <button
                onClick={() => { engineRef.current?.audio.playUiCue('back'); engineRef.current?.returnToMenu(); }}
                className="btn-tactile w-full flex items-center justify-center gap-2 rounded-xl bg-white/6 py-2.5 text-sm font-semibold text-slate-300 cursor-pointer"
              >
                <Home className="h-4 w-4" />
                <span>Main Menu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER SCREEN */}
      {snapshot.mode === 'gameover' && snapshot.runSummary && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/68 p-4">
          <div className="modal-enter w-full max-w-md rounded-2xl bg-slate-900 border border-white/14 p-6 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold leading-tight">
                  {snapshot.runSummary.isNewBest ? 'New Best Run!' : 'Run Complete'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Every step counted toward your texture mastery.
                </p>
              </div>
              <div className="text-right">
                <div className="font-mono-num text-xs text-slate-400">Best</div>
                <div className="font-mono-num text-sm font-bold text-amber-300">
                  {snapshot.runSummary.bestScore.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 mb-4">
              <div className="rounded-xl bg-white/6 p-3 text-center">
                <div className="text-[11px] text-slate-400">Score</div>
                <div className="font-mono-num text-lg font-bold mt-0.5">{snapshot.runSummary.score.toLocaleString()}</div>
              </div>
              <div className="rounded-xl bg-white/6 p-3 text-center">
                <div className="text-[11px] text-slate-400">Distance</div>
                <div className="font-mono-num text-lg font-bold mt-0.5">{snapshot.runSummary.distance}m</div>
              </div>
              <div className="rounded-xl bg-white/6 p-3 text-center">
                <div className="text-[11px] text-slate-400">Tokens</div>
                <div className="font-mono-num text-lg font-bold text-amber-300 mt-0.5">+{snapshot.runSummary.tokensEarned}</div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-300 mb-3 px-1 font-mono-num">
              <span>{snapshot.runSummary.bubblesPopped} popped</span>
              <span>·</span>
              <span>{snapshot.runSummary.nearMisses} near misses</span>
              <span>·</span>
              <span>×{snapshot.runSummary.maxCombo} max combo</span>
            </div>

            <div className="mb-5">
              <div className="text-[11px] text-slate-400 mb-1.5">Textures Encountered</div>
              <div className="flex flex-wrap gap-1.5">
                {snapshot.runSummary.texturesEncountered.map((id) => (
                  <div
                    key={id}
                    className="flex items-center gap-1.5 rounded-lg bg-white/6 border border-white/10 px-2 py-1 text-[11px] font-semibold"
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: MATERIALS[id].baseColor }} />
                    <span>{MATERIALS[id].shortName}</span>
                  </div>
                ))}
              </div>
            </div>

            {snapshot.runSummary.newAchievements.length > 0 && (
              <div className="mb-4 rounded-xl bg-amber-400/14 border border-amber-300/35 px-3 py-2 text-xs text-amber-200 font-semibold">
                Trophy unlocked: {snapshot.runSummary.newAchievements.map((a) => a.title).join(', ')}
              </div>
            )}

            <div className="flex gap-2.5">
              <button
                onClick={() => { engineRef.current?.startGame(); engineRef.current?.audio.playUiCue('confirm'); }}
                className="btn-tactile flex-1 flex items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-bold text-slate-950 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
              <button
                onClick={() => { engineRef.current?.audio.playUiCue('back'); engineRef.current?.returnToMenu(); }}
                className="btn-tactile flex items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold text-white cursor-pointer"
              >
                <Home className="h-4 w-4" />
                <span>Menu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TEXTURE LABORATORY */}
      {snapshot.mode === 'lab' && (
        <>
          <div className="pointer-events-none fixed left-1/2 top-[16%] z-30 w-full max-w-xs">
            {snapshot.toasts.map((t) => (
              <div key={t.id} className="toast-pop absolute left-1/2 text-center whitespace-nowrap">
                <div
                  className="font-display text-xl font-extrabold drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]"
                  style={{ color: t.color }}
                >
                  {t.text}
                </div>
                {t.subtext && (
                  <div className="text-xs font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                    {t.subtext}
                  </div>
                )}
              </div>
            ))}
          </div>
          <TextureLabOverlay
            config={labConfig}
            saveData={saveData}
            reactionLabel={snapshot.labReactionLabel}
            activeComboId={snapshot.labActiveComboId}
            onChange={updateLab}
            onDropBall={() => engineRef.current?.dropLabBall()}
            onWavePulse={() => engineRef.current?.triggerLabWavePulse()}
            onResetSurface={() => engineRef.current?.resetLabSurface()}
            onPreviewSound={(id) => engineRef.current?.previewMaterialSound(id)}
            onBack={() => engineRef.current?.returnToMenu()}
          />
        </>
      )}

      {/* MODALS */}
      {modal === 'characters' && (
        <CharactersModal
          saveData={saveData}
          onSelectSkin={(id) => engineRef.current?.progression.buyOrSelectSkin(id)}
          onSelectTrail={(id) => engineRef.current?.progression.buyOrSelectTrail(id)}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'collection' && (
        <CollectionModal
          saveData={saveData}
          onClaimChallenge={(id) => engineRef.current?.progression.claimChallenge(id)}
          onPreviewSound={(id) => engineRef.current?.previewMaterialSound(id)}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'settings' && (
        <SettingsModal
          saveData={saveData}
          onAudioChange={(partial) => engineRef.current?.progression.updateAudio(partial)}
          onQualityChange={(q) => engineRef.current?.progression.updateQuality(q)}
          onReset={() => engineRef.current?.progression.resetAll()}
          onClose={() => setModal('none')}
        />
      )}
    </div>
  );
}

export default App;
