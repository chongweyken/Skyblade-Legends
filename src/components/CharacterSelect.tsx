import { ArrowLeft, Play, ArrowLeftRight } from 'lucide-react';
import { ANIME_DUOS, ANIME_DUO_LIST, CHARACTER_FORMS, STAGE_LIST } from '../game/roster';
import type { AIDifficulty, AnimeId, GameMode, MatchConfig, StageId } from '../game/types';
import { useState } from 'react';

interface CharacterSelectProps {
  config: MatchConfig;
  onChangeConfig: (partial: Partial<MatchConfig>) => void;
  onStartMatch: () => void;
  onBack: () => void;
}

const STAT_LABELS: Array<{ key: 'attack' | 'speed' | 'defense' | 'dexterity'; label: string }> = [
  { key: 'attack', label: 'ATK' },
  { key: 'speed', label: 'SPD' },
  { key: 'defense', label: 'DEF' },
  { key: 'dexterity', label: 'DEX' },
];

export function CharacterSelect({
  config,
  onChangeConfig,
  onStartMatch,
  onBack,
}: CharacterSelectProps) {
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const p1Duo = ANIME_DUOS[config.p1Anime];
  const p2Duo = ANIME_DUOS[config.p2Anime];

  const handlePickAnime = (id: AnimeId) => {
    if (activeSlot === 0) {
      onChangeConfig({ p1Anime: id });
      setActiveSlot(1);
    } else {
      onChangeConfig({ p2Anime: id });
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto bg-[#102033]/88 p-4 md:p-7">
      {/* Top row: Back & Title & Mode segmented tabs */}
      <div className="mx-auto flex w-full max-w-[1340px] flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border-2 border-[#161b2a] bg-[#f8fafc] px-3.5 py-2 text-sm font-bold text-[#161b2a] shadow-[0_3px_0_#161b2a] hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-[#ffd452]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>
          <div>
            <h1
              className="hud-text-stroke-sm text-2xl font-extrabold tracking-tight text-white md:text-3xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Choose Anime Duo &amp; Arena
            </h1>
            <p className="text-xs font-medium text-slate-300">
              Press U (or 4) mid-match to swap between both characters and their separate skills.
            </p>
          </div>
        </div>

        {/* Mode selector */}
        <div className="flex items-center gap-1 rounded-lg border-2 border-[#161b2a] bg-[#162238] p-1">
          {([
            { id: '1p', label: '1P vs AI' },
            { id: '2p', label: '2P Local' },
            { id: 'training', label: 'Training' },
          ] as Array<{ id: GameMode; label: string }>).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeConfig({ mode: m.id })}
              className={`cursor-pointer whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors ${
                config.mode === m.id
                  ? 'bg-[#ffd452] text-[#161b2a]'
                  : 'text-slate-200 hover:bg-[#233252]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3-column duo selection layout */}
      <div className="mx-auto my-4 grid w-full max-w-[1340px] grid-cols-1 items-stretch gap-4 lg:grid-cols-[310px_1fr_310px]">
        <DuoPreviewCard
          slotLabel="P1"
          accent="#38bdf8"
          animeId={p1Duo.id}
          isActive={activeSlot === 0}
          onSelectSlot={() => setActiveSlot(0)}
        />

        {/* Center 5-Anime Roster Grid & Stage Picker */}
        <div className="flex flex-col justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-200">
              <span>
                Selecting for{' '}
                <strong className={activeSlot === 0 ? 'text-[#38bdf8]' : 'text-[#fb7185]'}>
                  {activeSlot === 0 ? 'Player 1' : config.mode === '2p' ? 'Player 2' : 'CPU Rival'}
                </strong>
              </span>
              <span className="text-slate-300">5 Anime Duos · 10 Fighters · 40 Signatures</span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {ANIME_DUO_LIST.map((duo) => {
                const isP1 = config.p1Anime === duo.id;
                const isP2 = config.p2Anime === duo.id;
                return (
                  <button
                    key={duo.id}
                    type="button"
                    data-testid={`duo-card-${duo.id}`}
                    onClick={() => handlePickAnime(duo.id)}
                    aria-label={`Select ${duo.animeTitle} duo: ${duo.duoLabel}`}
                    className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-lg border-2 bg-[#1a263e] text-left shadow-[0_4px_0_#161b2a] transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#ffd452] ${
                      isP1
                        ? 'border-[#38bdf8]'
                        : isP2
                        ? 'border-[#fb7185]'
                        : 'border-[#161b2a]'
                    }`}
                  >
                    <div className="relative h-32 w-full overflow-hidden bg-[#243452]">
                      <img
                        src={duo.duoPortraitUrl}
                        alt={`${duo.animeTitle}: ${duo.duoLabel}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                      />
                      {/* Split center divider line highlighting the 2-character swap */}
                      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#161b2a]/70" />
                      {(isP1 || isP2) && (
                        <div className="absolute bottom-1.5 left-1.5 flex gap-1 font-mono text-[10px] font-extrabold text-white">
                          {isP1 && (
                            <span className="rounded border border-[#161b2a] bg-[#0284c7] px-1.5 py-0.5">
                              P1
                            </span>
                          )}
                          {isP2 && (
                            <span className="rounded border border-[#161b2a] bg-[#e11d48] px-1.5 py-0.5">
                              {config.mode === '2p' ? 'P2' : 'CPU'}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="px-2.5 py-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-sm font-extrabold text-white">
                          {duo.animeTitle}
                        </span>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: duo.accentColor }}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="truncate text-[11px] font-medium text-slate-300">
                        {duo.duoLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Arena Stage Selector */}
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-200">Arena Stage</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {STAGE_LIST.map((stage) => {
                const selected = config.stageId === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => onChangeConfig({ stageId: stage.id as StageId })}
                    className={`cursor-pointer rounded-lg border-2 p-3 text-left shadow-[0_3px_0_#161b2a] transition-colors ${
                      selected
                        ? 'border-[#ffd452] bg-[#243859] text-white'
                        : 'border-[#161b2a] bg-[#162238] text-slate-200 hover:bg-[#1e2d4a]'
                    }`}
                  >
                    <div className="truncate whitespace-nowrap text-sm font-bold">{stage.name}</div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-300">{stage.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <DuoPreviewCard
          slotLabel={config.mode === '2p' ? 'P2' : 'CPU'}
          accent="#fb7185"
          animeId={p2Duo.id}
          isActive={activeSlot === 1}
          onSelectSlot={() => setActiveSlot(1)}
        />
      </div>

      {/* Bottom match options & primary Start Match CTA */}
      <div className="mx-auto flex w-full max-w-[1340px] flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4">
        <div className="flex flex-wrap items-center gap-5">
          {config.mode !== '2p' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-300">AI Level</span>
              <div className="flex rounded-lg border-2 border-[#161b2a] bg-[#162238] p-0.5">
                {([
                  { id: 'rookie', label: 'Rookie' },
                  { id: 'rival', label: 'Rival' },
                  { id: 'champion', label: 'Champion' },
                ] as Array<{ id: AIDifficulty; label: string }>).map((diff) => (
                  <button
                    key={diff.id}
                    type="button"
                    onClick={() => onChangeConfig({ aiDifficulty: diff.id })}
                    className={`cursor-pointer whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                      config.aiDifficulty === diff.id
                        ? 'bg-[#38bdf8] text-[#161b2a]'
                        : 'text-slate-200 hover:bg-[#233252]'
                    }`}
                  >
                    {diff.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {config.mode !== 'training' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-300">Stocks</span>
              <div className="flex rounded-lg border-2 border-[#161b2a] bg-[#162238] p-0.5">
                {[1, 3, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onChangeConfig({ stocks: n })}
                    className={`cursor-pointer whitespace-nowrap shrink-0 rounded-md px-3 py-1 font-mono text-xs font-bold tabular-nums transition-colors ${
                      config.stocks === n
                        ? 'bg-[#ffd452] text-[#161b2a]'
                        : 'text-slate-200 hover:bg-[#233252]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStartMatch();
          }}
          className="inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg border-2 border-[#161b2a] bg-[#e63e45] px-8 py-3 text-base font-bold text-white shadow-[0_4px_0_#161b2a] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#f04a51] active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#ffd452]"
        >
          <Play className="h-5 w-5 fill-current" aria-hidden="true" />
          Start Match
        </button>
      </div>
    </div>
  );
}

interface DuoPreviewCardProps {
  slotLabel: string;
  accent: string;
  animeId: AnimeId;
  isActive: boolean;
  onSelectSlot: () => void;
}

function DuoPreviewCard({
  slotLabel,
  accent,
  animeId,
  isActive,
  onSelectSlot,
}: DuoPreviewCardProps) {
  const [inspectIdx, setInspectIdx] = useState<0 | 1>(0);
  const duo = ANIME_DUOS[animeId];
  const formA = CHARACTER_FORMS[duo.forms[0]];
  const formB = CHARACTER_FORMS[duo.forms[1]];
  const activeForm = inspectIdx === 0 ? formA : formB;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelectSlot}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectSlot();
        }
      }}
      className="flex cursor-pointer flex-col overflow-hidden rounded-xl border-2 bg-[#162238] text-left shadow-[0_5px_0_#161b2a] transition-colors"
      style={{ borderColor: isActive ? accent : '#161b2a' }}
    >
      {/* Split-duo portrait with active highlight */}
      <div className="relative h-36 w-full overflow-hidden bg-[#1e2c48]">
        <img
          src={duo.duoPortraitUrl}
          alt={`${duo.animeTitle}: ${duo.duoLabel}`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-top"
        />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#161b2a]" />
        {/* Dim inactive half slightly */}
        <div
          className="pointer-events-none absolute inset-y-0 w-1/2 bg-[#0f172a]/45 transition-all"
          style={{ left: inspectIdx === 0 ? '50%' : '0%' }}
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#162238] via-[#162238]/75 to-transparent px-3.5 pb-2 pt-7">
          <div className="flex items-baseline justify-between gap-2">
            <span
              className="text-lg font-extrabold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {duo.animeTitle}
            </span>
            <span className="font-mono text-xs font-bold" style={{ color: accent }}>
              {slotLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Partner Toggle Tabs */}
      <div className="grid grid-cols-2 gap-1.5 border-b border-white/10 bg-[#101a2c] p-2">
        {([formA, formB] as const).map((form, idx) => {
          const selected = inspectIdx === idx;
          return (
            <button
              key={form.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setInspectIdx(idx as 0 | 1);
                onSelectSlot();
              }}
              className={`flex cursor-pointer items-center justify-center gap-1 rounded-md border px-2 py-1 text-xs font-bold transition-colors ${
                selected
                  ? 'border-[#ffd452] bg-[#243859] text-white'
                  : 'border-[#161b2a] bg-[#162238] text-slate-300 hover:bg-[#1e2d4a]'
              }`}
            >
              {form.name}
            </button>
          );
        })}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-extrabold text-white">{activeForm.name}</span>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-300">
              <ArrowLeftRight className="h-3 w-3 text-[#ffd452]" aria-hidden="true" />
              {inspectIdx === 0 ? formB.name : formA.name}
            </span>
          </div>
          <div className="space-y-1.5">
            {STAT_LABELS.map(({ key, label }) => {
              const val = activeForm.stats[key];
              return (
                <div key={key} className="grid grid-cols-[32px_1fr_18px] items-center gap-2 text-[11px]">
                  <span className="font-mono font-bold text-slate-300">{label}</span>
                  <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[#0f172a]">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${val * 10}%`,
                        backgroundColor: activeForm.palette.accent,
                      }}
                    />
                  </div>
                  <span className="text-right font-mono tabular-nums text-slate-200">{val}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Passive Trait, 4 Signatures, Combo Route & Ultimate */}
        <div className="space-y-2 border-t border-white/10 pt-2.5">
          <div className="space-y-0.5 text-[10px]">
            <div className="font-mono font-bold uppercase text-[#67e8f9]">
              {activeForm.passiveName}
            </div>
            <p className="leading-snug text-slate-300">
              {activeForm.passiveDesc}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-1 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-[#ffd452]">K</span>
              <span className="truncate font-semibold text-white">{activeForm.signatures.nsig.name}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-[#ffd452]">→K</span>
              <span className="truncate font-semibold text-white">{activeForm.signatures.ssig.name}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-[#ffd452]">↓K</span>
              <span className="truncate font-semibold text-white">{activeForm.signatures.dsig.name}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-[#67e8f9]">Air K</span>
              <span className="truncate font-semibold text-white">{activeForm.signatures.asig.name}</span>
            </div>
          </div>

          <div className="rounded-md bg-[#101a2c] px-2 py-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2 font-mono font-bold">
              <span className="truncate text-[#ffd452]">ULT [I]: {activeForm.ultimate.name}</span>
              <span
                className={`shrink-0 text-[9px] ${
                  activeForm.ultimate.type === 'domain'
                    ? 'text-[#38bdf8]'
                    : activeForm.ultimate.type === 'transform'
                    ? 'text-[#f97316]'
                    : 'text-[#c084fc]'
                }`}
              >
                {activeForm.ultimate.type === 'domain'
                  ? 'SURE-HIT'
                  : activeForm.ultimate.type === 'transform'
                  ? 'TRANSFORM'
                  : 'AIMED'}
              </span>
            </div>
            <div className="mt-0.5 truncate text-slate-300">
              Combo: {activeForm.comboRoute}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
