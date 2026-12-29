import { useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CircleDot,
  FlaskConical,
  Footprints,
  RotateCcw,
  Sliders,
  Volume2,
  Waves,
} from 'lucide-react';
import {
  findMaterialCombo,
  MATERIAL_COMBOS,
  MATERIAL_ORDER,
  MATERIALS,
} from '../game/MaterialRegistry';
import type { LabConfig, MaterialId, SaveData } from '../game/types';

interface Props {
  config: LabConfig;
  saveData: SaveData;
  reactionLabel: string;
  activeComboId: string | null;
  onChange: (partial: Partial<LabConfig>) => void;
  onDropBall: () => void;
  onWavePulse: () => void;
  onResetSurface: () => void;
  onPreviewSound: (id: MaterialId) => void;
  onBack: () => void;
}

const COLOR_SWATCHES = ['#4be37b', '#f3c178', '#ff6b4a', '#a8e6ff', '#ff7fa3', '#6de5ff', '#d9e4f2', '#fff2f6', '#fde047'];

export function TextureLabOverlay({
  config,
  saveData,
  reactionLabel,
  activeComboId,
  onChange,
  onDropBall,
  onWavePulse,
  onResetSurface,
  onPreviewSound,
  onBack,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<'materials' | 'mix' | 'physics'>('materials');

  const activeCombo = activeComboId ? MATERIAL_COMBOS.find((c) => c.id === activeComboId) : null;

  const selectPrimary = (id: MaterialId) => {
    const def = MATERIALS[id];
    onPreviewSound(id);
    onChange({
      materialA: id,
      colorTint: def.baseColor,
      elasticity: def.properties.elasticity,
      softness: def.properties.compressionStrength,
      recoverySpeed: def.properties.recoverySpeed,
      particleIntensity: def.properties.particleIntensity,
    });
  };

  const selectMix = (b: MaterialId | null) => {
    const combo = findMaterialCombo(config.materialA, b);
    if (combo) {
      onChange({
        materialB: b,
        colorTint: combo.primaryColor,
        elasticity: combo.propertiesOverride.elasticity ?? config.elasticity,
        softness: combo.propertiesOverride.compressionStrength ?? config.softness,
        recoverySpeed: combo.propertiesOverride.recoverySpeed ?? config.recoverySpeed,
      });
    } else {
      onChange({ materialB: b });
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top minimal bar */}
      <div className="flex items-start justify-between gap-3 p-3 sm:p-5">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            onClick={onBack}
            className="btn-tactile flex items-center gap-2 rounded-xl bg-slate-900/90 px-3.5 py-2 text-sm font-semibold text-white border border-white/15 shadow-lg cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="rounded-xl bg-slate-900/86 px-3.5 py-2 border border-white/12 text-white">
            <div className="font-display text-sm font-bold leading-tight">Texture Lab</div>
            <div className="text-[11px] text-slate-300 font-mono-num">
              {saveData.discoveredCombos.length}/{MATERIAL_COMBOS.length} combos discovered · {reactionLabel}
            </div>
          </div>
        </div>

        {/* Quick physical test triggers (top right, out of center) */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
          <button
            onClick={onDropBall}
            className="btn-tactile flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-md cursor-pointer"
          >
            <CircleDot className="h-3.5 w-3.5" />
            <span>Drop Ball</span>
          </button>
          <button
            onClick={onWavePulse}
            className="btn-tactile flex items-center gap-1.5 rounded-xl bg-slate-900/90 px-3 py-2 text-xs font-semibold text-white border border-white/15 cursor-pointer"
          >
            <Waves className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Pulse</span>
          </button>
          <button
            onClick={() => onPreviewSound(config.materialA)}
            title="Hear surface ASMR sound"
            className="btn-tactile flex items-center gap-1.5 rounded-xl bg-slate-900/90 px-3 py-2 text-xs font-semibold text-white border border-white/15 cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Hear Sound</span>
          </button>
          <button
            onClick={() => onChange({ autoWalk: !config.autoWalk })}
            className={`btn-tactile flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border cursor-pointer ${
              config.autoWalk
                ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                : 'bg-slate-900/90 text-white border-white/15'
            }`}
          >
            <Footprints className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{config.autoWalk ? 'Walking' : 'Auto Walk'}</span>
          </button>
          <button
            onClick={onResetSurface}
            title="Refresh surface"
            className="btn-tactile flex items-center justify-center rounded-xl bg-slate-900/90 p-2 text-white border border-white/15 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Collapsible bottom dock (zero center occlusion) */}
      <div className="flex flex-col items-center px-3 pb-3 sm:pb-5">
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-t-xl rounded-b-md bg-slate-900/92 px-3.5 py-1 text-[11px] font-semibold text-slate-200 border border-white/15 cursor-pointer"
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        {!collapsed && (
          <div className="pointer-events-auto w-full max-w-[920px] rounded-2xl bg-slate-950/92 border border-white/14 shadow-2xl p-3 sm:p-4 text-white">
            {/* Tab switcher + active combo indicator */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-xl bg-white/8 p-1">
                <button
                  onClick={() => setTab('materials')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'materials' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Waves className="h-3.5 w-3.5" />
                  <span>Surface</span>
                </button>
                <button
                  onClick={() => setTab('mix')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'mix' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>Mix & Discover</span>
                </button>
                <button
                  onClick={() => setTab('physics')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'physics' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>Physics</span>
                </button>
              </div>

              {activeCombo ? (
                <div className="text-xs font-semibold text-amber-300">
                  {activeCombo.name}
                </div>
              ) : (
                <div className="text-[11px] text-slate-400">
                  Click or drag on the 3D pad to test reactions
                </div>
              )}
            </div>

            {tab === 'materials' && (
              <div className="flex gap-2 overflow-x-auto pb-1 clean-scroll">
                {MATERIAL_ORDER.map((id) => {
                  const m = MATERIALS[id];
                  const active = config.materialA === id;
                  return (
                    <button
                      key={id}
                      onClick={() => selectPrimary(id)}
                      className={`btn-tactile shrink-0 flex flex-col items-start rounded-xl px-3 py-2 border text-left cursor-pointer min-w-[96px] ${
                        active
                          ? 'bg-white text-slate-950 border-white shadow-md'
                          : 'bg-white/6 text-slate-100 border-white/10 hover:bg-white/12'
                      }`}
                    >
                      <span
                        className="mb-1.5 h-3.5 w-8 rounded-full border border-black/20"
                        style={{ backgroundColor: m.baseColor }}
                      />
                      <span className="text-xs font-bold leading-tight whitespace-nowrap">{m.shortName}</span>
                      <span className={`text-[10px] leading-tight mt-0.5 ${active ? 'text-slate-600' : 'text-slate-400'}`}>
                        {m.audioHint.split(' ').slice(0, 2).join(' ')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'mix' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-400 mr-1">Mix {MATERIALS[config.materialA].shortName} with:</span>
                  <button
                    onClick={() => selectMix(null)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                      !config.materialB ? 'bg-white text-slate-950 border-white' : 'bg-white/6 text-slate-300 border-white/12'
                    }`}
                  >
                    None
                  </button>
                  {MATERIAL_ORDER.filter((id) => id !== config.materialA).map((id) => {
                    const m = MATERIALS[id];
                    const selected = config.materialB === id;
                    const isSpecial = !!findMaterialCombo(config.materialA, id);
                    return (
                      <button
                        key={id}
                        onClick={() => selectMix(id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold border cursor-pointer flex items-center gap-1.5 ${
                          selected
                            ? 'bg-amber-400 text-slate-950 border-amber-200'
                            : isSpecial
                            ? 'bg-indigo-500/25 text-indigo-100 border-indigo-400/40 hover:bg-indigo-500/35'
                            : 'bg-white/6 text-slate-200 border-white/10 hover:bg-white/12'
                        }`}
                      >
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.baseColor }} />
                        <span>{m.shortName}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Discoverable Recipe Hints */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 max-h-32 overflow-y-auto clean-scroll pr-1">
                  {MATERIAL_COMBOS.map((c) => {
                    const found = saveData.discoveredCombos.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        onClick={() => {
                          onChange({
                            materialA: c.a,
                            materialB: c.b,
                            colorTint: c.primaryColor,
                            elasticity: c.propertiesOverride.elasticity ?? config.elasticity,
                            softness: c.propertiesOverride.compressionStrength ?? config.softness,
                            recoverySpeed: c.propertiesOverride.recoverySpeed ?? config.recoverySpeed,
                          });
                        }}
                        className={`rounded-lg p-2 text-left border text-[11px] cursor-pointer transition-colors ${
                          activeComboId === c.id
                            ? 'bg-amber-400/20 border-amber-300 text-white'
                            : found
                            ? 'bg-white/8 border-white/15 text-slate-100 hover:bg-white/14'
                            : 'bg-white/4 border-white/8 text-slate-400 hover:bg-white/10'
                        }`}
                      >
                        <div className="font-semibold truncate">{found ? c.name.split(' ')[0] + ' ' + (c.name.split(' ')[1] ?? '') : 'Mystery'}</div>
                        <div className="text-[10px] opacity-75">
                          {MATERIALS[c.a].shortName} + {MATERIALS[c.b].shortName}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'physics' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-center">
                <label className="block">
                  <div className="mb-1 flex justify-between text-[11px] font-semibold">
                    <span className="text-slate-300">Elasticity</span>
                    <span className="font-mono-num text-amber-300">{config.elasticity.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={1.5}
                    step={0.05}
                    value={config.elasticity}
                    onChange={(e) => onChange({ elasticity: parseFloat(e.target.value) })}
                    className="tactile-slider"
                  />
                </label>

                <label className="block">
                  <div className="mb-1 flex justify-between text-[11px] font-semibold">
                    <span className="text-slate-300">Softness</span>
                    <span className="font-mono-num text-amber-300">{config.softness.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1.5}
                    step={0.05}
                    value={config.softness}
                    onChange={(e) => onChange({ softness: parseFloat(e.target.value) })}
                    className="tactile-slider"
                  />
                </label>

                <label className="block">
                  <div className="mb-1 flex justify-between text-[11px] font-semibold">
                    <span className="text-slate-300">Impact</span>
                    <span className="font-mono-num text-amber-300">{config.impactIntensity.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={1.8}
                    step={0.05}
                    value={config.impactIntensity}
                    onChange={(e) => onChange({ impactIntensity: parseFloat(e.target.value) })}
                    className="tactile-slider"
                  />
                </label>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-300">Surface Tint</div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        aria-label={`Set tint ${hex}`}
                        onClick={() => onChange({ colorTint: hex })}
                        className={`h-5 w-5 rounded-full border-2 cursor-pointer transition-transform ${
                          config.colorTint.toLowerCase() === hex.toLowerCase()
                            ? 'border-white scale-115'
                            : 'border-white/25 hover:scale-110'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
