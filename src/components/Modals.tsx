import { useState } from 'react';
import { Check, Coins, Lock, Volume2, VolumeX, X } from 'lucide-react';
import {
  ACHIEVEMENTS,
  CHARACTER_SKINS,
  DAILY_CHALLENGES,
  getMasteryLevel,
  MATERIAL_COMBOS,
  MATERIAL_ORDER,
  MATERIALS,
  TRAILS,
  WEEKLY_CHALLENGES,
} from '../game/MaterialRegistry';
import type { MaterialId, QualityLevel, SaveData } from '../game/types';

function ModalFrame({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-4">
      <div className="modal-enter relative flex max-h-[88vh] w-full max-w-[780px] flex-col rounded-2xl bg-slate-900 border border-white/14 shadow-2xl text-white overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-bold leading-tight">{title}</h2>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="btn-tactile rounded-xl bg-white/8 p-2 text-slate-200 hover:bg-white/16 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="clean-scroll overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function CharactersModal({
  saveData,
  onSelectSkin,
  onSelectTrail,
  onClose,
}: {
  saveData: SaveData;
  onSelectSkin: (id: string) => void;
  onSelectTrail: (id: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'skins' | 'trails'>('skins');

  return (
    <ModalFrame
      title="Characters & Trails"
      subtitle={`${saveData.tokens} Texture Tokens available`}
      onClose={onClose}
    >
      <div className="mb-4 flex items-center gap-1 rounded-xl bg-white/6 p-1 w-fit">
        <button
          onClick={() => setTab('skins')}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'skins' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          Runners ({saveData.unlockedSkins.length}/{CHARACTER_SKINS.length})
        </button>
        <button
          onClick={() => setTab('trails')}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'trails' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          Trails ({saveData.unlockedTrails.length}/{TRAILS.length})
        </button>
      </div>

      {tab === 'skins' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CHARACTER_SKINS.map((skin) => {
            const unlocked = saveData.unlockedSkins.includes(skin.id);
            const selected = saveData.selectedSkin === skin.id;
            const canAfford = saveData.tokens >= skin.cost;
            return (
              <div
                key={skin.id}
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  selected ? 'bg-white/10 border-amber-300' : 'bg-white/4 border-white/10'
                }`}
              >
                <div>
                  {/* Color preview silhouette swatch */}
                  <div className="mb-3 flex items-center gap-3">
                    <div
                      className="h-12 w-12 rounded-2xl border-2 border-white/30 flex items-center justify-center shadow-inner"
                      style={{ background: `linear-gradient(135deg, ${skin.bodyColor}, ${skin.bellyColor})` }}
                    >
                      <div className="h-3.5 w-7 rounded-md" style={{ backgroundColor: skin.visorColor }} />
                    </div>
                    <div>
                      <div className="font-display text-base font-bold leading-tight">{skin.name}</div>
                      <div className="flex gap-1 mt-1">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: skin.accentColor }} />
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: skin.shoeColor }} />
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 mb-3 leading-relaxed">{skin.description}</p>
                </div>

                <button
                  onClick={() => onSelectSkin(skin.id)}
                  disabled={!unlocked && !canAfford}
                  className={`btn-tactile w-full rounded-xl py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    selected
                      ? 'bg-emerald-400 text-slate-950'
                      : unlocked
                      ? 'bg-white text-slate-950'
                      : canAfford
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {selected ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Equipped</span>
                    </>
                  ) : unlocked ? (
                    <span>Equip</span>
                  ) : (
                    <>
                      {canAfford ? <Coins className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                      <span className="font-mono-num">Unlock · {skin.cost}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TRAILS.map((trail) => {
            const unlocked = saveData.unlockedTrails.includes(trail.id);
            const selected = saveData.selectedTrail === trail.id;
            const canAfford = saveData.tokens >= trail.cost;
            return (
              <div
                key={trail.id}
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  selected ? 'bg-white/10 border-amber-300' : 'bg-white/4 border-white/10'
                }`}
              >
                <div>
                  <div className="mb-3 flex items-center gap-3">
                    <div
                      className="h-10 w-10 rounded-full border border-white/30"
                      style={{ background: `linear-gradient(135deg, ${trail.color}, ${trail.secondaryColor})` }}
                    />
                    <div className="font-display text-base font-bold">{trail.name}</div>
                  </div>
                  <p className="text-xs text-slate-300 mb-3">{trail.description}</p>
                </div>
                <button
                  onClick={() => onSelectTrail(trail.id)}
                  disabled={!unlocked && !canAfford}
                  className={`btn-tactile w-full rounded-xl py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    selected
                      ? 'bg-emerald-400 text-slate-950'
                      : unlocked
                      ? 'bg-white text-slate-950'
                      : canAfford
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {selected ? 'Equipped' : unlocked ? 'Equip' : `Unlock · ${trail.cost}`}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ModalFrame>
  );
}

export function CollectionModal({
  saveData,
  onClaimChallenge,
  onPreviewSound,
  onClose,
}: {
  saveData: SaveData;
  onClaimChallenge: (id: string) => void;
  onPreviewSound?: (id: MaterialId) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'surfaces' | 'combos' | 'challenges' | 'achievements'>('surfaces');

  return (
    <ModalFrame
      title="Collection & Progress"
      subtitle={`Best Score ${saveData.bestScore.toLocaleString()} · Best Distance ${saveData.bestDistance}m · ${saveData.totalFootsteps.toLocaleString()} steps`}
      onClose={onClose}
    >
      <div className="mb-4 flex flex-wrap items-center gap-1 rounded-xl bg-white/6 p-1 w-fit">
        {([
          ['surfaces', `Surfaces (${saveData.encounteredMaterials.length}/${MATERIAL_ORDER.length})`],
          ['combos', `Lab Combos (${saveData.discoveredCombos.length}/${MATERIAL_COMBOS.length})`],
          ['challenges', 'Challenges'],
          ['achievements', `Trophies (${saveData.claimedAchievements.length}/${ACHIEVEMENTS.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              tab === key ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'surfaces' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {MATERIAL_ORDER.map((id) => {
            const m = MATERIALS[id];
            const steps = saveData.materialFootsteps[id] ?? 0;
            const mastery = getMasteryLevel(steps, id);
            const seen = saveData.encounteredMaterials.includes(id);
            return (
              <div key={id} className="rounded-xl bg-white/5 border border-white/10 p-3.5">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-9 w-9 rounded-xl border border-white/25 shrink-0"
                      style={{ background: `linear-gradient(135deg, ${m.baseColor}, ${m.secondaryColor})` }}
                    />
                    <div>
                      <div className="font-display text-sm font-bold leading-tight">{m.name}</div>
                      <div className="text-[11px] text-slate-400">{m.audioHint}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onPreviewSound && (
                      <button
                        type="button"
                        onClick={() => onPreviewSound(id)}
                        title={`Hear ${m.name}`}
                        aria-label={`Hear ${m.name} sound`}
                        className="btn-tactile flex h-7 w-7 items-center justify-center rounded-lg bg-white/8 text-slate-200 hover:bg-white/18 border border-white/12 cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span className="text-xs font-mono-num font-bold text-amber-300">
                      {seen ? `Tier ${mastery.level}/5` : 'New'}
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden mb-1">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.round(mastery.progress * 100)}%`, backgroundColor: m.baseColor }}
                  />
                </div>
                <div className="text-[11px] text-slate-400 font-mono-num">
                  {steps} steps · next tier at {mastery.nextTarget}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'combos' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {MATERIAL_COMBOS.map((c) => {
            const found = saveData.discoveredCombos.includes(c.id);
            return (
              <div
                key={c.id}
                className={`rounded-xl border p-4 ${
                  found ? 'bg-white/8 border-amber-300/40' : 'bg-white/4 border-white/8'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="font-display text-sm font-bold">{found ? c.name : 'Undiscovered Fusion'}</div>
                  <div className="flex items-center gap-1">
                    <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: MATERIALS[c.a].baseColor }} />
                    <span className="text-xs text-slate-400">+</span>
                    <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: MATERIALS[c.b].baseColor }} />
                  </div>
                </div>
                <p className="text-xs text-slate-300">
                  {found
                    ? c.description
                    : `Try mixing ${MATERIALS[c.a].shortName} + ${MATERIALS[c.b].shortName} inside the Texture Lab.`}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'challenges' && (
        <div className="space-y-5">
          {([
            ['Daily Challenges', DAILY_CHALLENGES, saveData.challengeProgress.daily],
            ['Weekly Challenges', WEEKLY_CHALLENGES, saveData.challengeProgress.weekly],
          ] as const).map(([heading, list, progMap]) => (
            <div key={heading}>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">{heading}</h3>
              <div className="space-y-2.5">
                {list.map((c) => {
                  const prog = progMap[c.id] ?? 0;
                  const pct = Math.min(100, Math.round((prog / c.target) * 100));
                  const done = prog >= c.target;
                  const claimed = saveData.claimedChallenges.includes(c.id);
                  return (
                    <div key={c.id} className="flex items-center justify-between gap-4 rounded-xl bg-white/5 border border-white/10 p-3.5">
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                          <span>{c.title}</span>
                          <span className="font-mono-num text-slate-300">
                            {Math.min(prog, c.target)}/{c.target}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <button
                        onClick={() => onClaimChallenge(c.id)}
                        disabled={!done || claimed}
                        className={`btn-tactile shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:cursor-default ${
                          claimed
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : done
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/8 text-slate-400'
                        }`}
                      >
                        {claimed ? 'Claimed' : `+${c.rewardTokens}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'achievements' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ACHIEVEMENTS.map((a) => {
            const unlocked = saveData.claimedAchievements.includes(a.id);
            return (
              <div
                key={a.id}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                  unlocked ? 'bg-amber-400/12 border-amber-300/40' : 'bg-white/4 border-white/8 opacity-75'
                }`}
              >
                <div>
                  <div className="font-display text-sm font-bold">{a.title}</div>
                  <div className="text-xs text-slate-300 mt-0.5">{a.description}</div>
                </div>
                <div className={`text-xs font-mono-num font-bold shrink-0 ${unlocked ? 'text-amber-300' : 'text-slate-400'}`}>
                  {unlocked ? 'Earned' : `+${a.rewardTokens}`}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ModalFrame>
  );
}

export function SettingsModal({
  saveData,
  onAudioChange,
  onQualityChange,
  onReset,
  onClose,
}: {
  saveData: SaveData;
  onAudioChange: (partial: Partial<SaveData['audio']>) => void;
  onQualityChange: (q: QualityLevel) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <ModalFrame title="Settings" subtitle="Tune ASMR soundscape and graphics quality" onClose={onClose}>
      <div className="space-y-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Audio Output</span>
            <button
              onClick={() => onAudioChange({ muted: !saveData.audio.muted })}
              className={`btn-tactile flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                saveData.audio.muted ? 'bg-rose-500 text-white' : 'bg-emerald-400 text-slate-950'
              }`}
            >
              {saveData.audio.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              <span>{saveData.audio.muted ? 'Muted' : 'Sound On'}</span>
            </button>
          </div>

          <label className="block">
            <div className="mb-1 flex justify-between text-xs font-semibold text-slate-300">
              <span>Master Volume</span>
              <span className="font-mono-num">{Math.round(saveData.audio.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={saveData.audio.masterVolume}
              onChange={(e) => onAudioChange({ masterVolume: parseFloat(e.target.value) })}
              className="tactile-slider"
            />
          </label>

          <label className="block">
            <div className="mb-1 flex justify-between text-xs font-semibold text-slate-300">
              <span>Footstep & Pop SFX</span>
              <span className="font-mono-num">{Math.round(saveData.audio.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={saveData.audio.sfxVolume}
              onChange={(e) => onAudioChange({ sfxVolume: parseFloat(e.target.value) })}
              className="tactile-slider"
            />
          </label>

          <label className="block">
            <div className="mb-1 flex justify-between text-xs font-semibold text-slate-300">
              <span>World Ambience</span>
              <span className="font-mono-num">{Math.round(saveData.audio.ambientVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={saveData.audio.ambientVolume}
              onChange={(e) => onAudioChange({ ambientVolume: parseFloat(e.target.value) })}
              className="tactile-slider"
            />
          </label>
        </div>

        <div className="border-t border-white/10 pt-5">
          <div className="text-sm font-semibold mb-2.5">Graphics Quality</div>
          <div className="grid grid-cols-4 gap-2">
            {(['auto', 'high', 'medium', 'low'] as const).map((q) => (
              <button
                key={q}
                onClick={() => onQualityChange(q)}
                className={`btn-tactile rounded-xl py-2 text-xs font-bold capitalize border cursor-pointer ${
                  saveData.quality === q
                    ? 'bg-white text-slate-950 border-white'
                    : 'bg-white/6 text-slate-300 border-white/12 hover:bg-white/12'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-white/10 pt-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold">Reset Local Progress</div>
            <div className="text-xs text-slate-400">Clears scores, unlocks, combos, and mastery records.</div>
          </div>
          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="btn-tactile rounded-xl bg-white/8 border border-white/15 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer shrink-0"
            >
              Reset
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  onReset();
                  setConfirmReset(false);
                }}
                className="btn-tactile rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Confirm Reset
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="btn-tactile rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </ModalFrame>
  );
}
