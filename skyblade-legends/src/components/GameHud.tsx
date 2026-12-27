import { Pause, RotateCcw, Volume2, VolumeX, ArrowLeftRight } from 'lucide-react';
import type { HudFighterSnapshot, HudSnapshot } from '../game/types';
import { getDamageTierColor } from '../game/rules';

interface GameHudProps {
  hud: HudSnapshot;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function CroppedPortrait({
  src,
  alt,
  side,
  borderColor,
}: {
  src: string;
  alt: string;
  side: 'left' | 'right';
  borderColor: string;
}) {
  return (
    <div
      className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 bg-[#101a2c]"
      style={{ borderColor }}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        className={`absolute top-0 h-full w-[200%] max-w-none object-cover object-top ${
          side === 'left' ? 'left-0' : '-left-full'
        }`}
      />
    </div>
  );
}

function FighterPlate({
  fighter,
  align,
  isTraining,
}: {
  fighter: HudFighterSnapshot;
  align: 'left' | 'right';
  isTraining: boolean;
}) {
  const tierColor = getDamageTierColor(fighter.damageTier);
  const slotColor = fighter.slot === 0 ? '#38bdf8' : '#fb7185';
  const stockCount = Math.min(5, fighter.maxStocks);
  const swapReady = fighter.swapReadyPct >= 1;

  return (
    <div className={`flex flex-col gap-1 ${align === 'right' ? 'items-end' : 'items-start'}`}>
      <div
        className={`flex items-center gap-2.5 rounded-xl border-2 border-[#161b2a] bg-[#162135]/90 px-3 py-2 shadow-[0_3px_0_rgba(22,27,42,0.9)] ${
          align === 'right' ? 'flex-row-reverse text-right' : 'text-left'
        }`}
        data-testid={`hud-fighter-${fighter.slot}`}
      >
        <CroppedPortrait
          src={fighter.duoPortraitUrl}
          alt={fighter.name}
          side={fighter.portraitSide}
          borderColor={slotColor}
        />

        {/* Identity, partner swap badge & stock pips */}
        <div
          className={`flex min-w-[116px] flex-col gap-0.5 ${
            align === 'right' ? 'items-end' : 'items-start'
          }`}
        >
          <div className={`flex items-center gap-1.5 ${align === 'right' ? 'flex-row-reverse' : ''}`}>
            <span
              className="text-sm font-extrabold leading-none text-white"
              style={{ fontFamily: 'var(--font-display)' }}
              data-testid={`fighter-name-${fighter.slot}`}
            >
              {fighter.name}
            </span>
            <span className="font-mono text-[10px] font-bold" style={{ color: slotColor }}>
              {fighter.slot === 0 ? 'P1' : fighter.isAI ? 'CPU' : 'P2'}
            </span>
          </div>

          <div
            className={`flex items-center gap-1 text-[10px] font-semibold ${
              swapReady ? 'text-[#ffd452]' : 'text-slate-400'
            } ${align === 'right' ? 'flex-row-reverse' : ''}`}
          >
            <ArrowLeftRight className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">
              {fighter.partnerName} {fighter.slot === 0 ? '[U]' : fighter.isAI ? '' : '[4]'}
            </span>
          </div>

          {/* Stock pips */}
          {!isTraining ? (
            <div className={`mt-0.5 flex items-center gap-1 ${align === 'right' ? 'flex-row-reverse' : ''}`}>
              {Array.from({ length: stockCount }).map((_, idx) => {
                const alive = idx < fighter.stocks;
                return (
                  <svg key={idx} viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
                    <path
                      d="M8 1.5 L14 8 L8 14.5 L2 8 Z"
                      fill={alive ? slotColor : '#1f2937'}
                      stroke="#0f172a"
                      strokeWidth="2"
                    />
                    {alive && <path d="M8 3.6 L11 7 L8 8 L5 7 Z" fill="#ffffff" opacity="0.65" />}
                  </svg>
                );
              })}
            </div>
          ) : (
            <span className="font-mono text-[10px] text-slate-300">Infinite stocks</span>
          )}
        </div>

        {/* Damage percentage & Dodge/Swap micro-bars */}
        <div className="flex flex-col items-center justify-center pl-1 pr-0.5">
          <span
            className="hud-text-stroke font-mono text-2xl font-bold leading-none tabular-nums"
            style={{ color: tierColor }}
            data-testid={`damage-${fighter.slot}`}
          >
            {fighter.damage}%
          </span>
          <div className="mt-1 flex flex-col gap-0.5">
            {/* Dodge bar */}
            <div className="h-1 w-11 overflow-hidden rounded-sm bg-[#0f172a]">
              <div
                className="h-full origin-left transition-transform duration-75"
                style={{
                  transform: `scaleX(${fighter.dodgeReadyPct})`,
                  backgroundColor: fighter.dodgeReadyPct >= 1 ? '#67e8f9' : '#64748b',
                }}
              />
            </div>
            {/* Tag swap bar */}
            <div className="h-1 w-11 overflow-hidden rounded-sm bg-[#0f172a]">
              <div
                className="h-full origin-left transition-transform duration-75"
                style={{
                  transform: `scaleX(${fighter.swapReadyPct})`,
                  backgroundColor: swapReady ? '#ffd452' : '#78716c',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Live Ultimate Meter bar — flips into active Transformation countdown bar during Baryon/Awakened Demon */}
      {fighter.transformPct > 0 && fighter.transformLabel ? (
        <div
          className={`flex w-full items-center gap-2 rounded-lg border border-[#fde047] bg-[#1a1026]/92 px-2.5 py-1 ${
            align === 'right' ? 'flex-row-reverse' : 'flex-row'
          }`}
          data-testid={`transform-bar-${fighter.slot}`}
        >
          <span className="font-mono text-[10px] font-extrabold whitespace-nowrap text-[#fde047]">
            {fighter.transformLabel}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-sm bg-[#0b1220]">
            <div
              className="h-full origin-left transition-transform duration-75"
              style={{
                transform: `scaleX(${fighter.transformPct})`,
                backgroundColor: fighter.accentColor,
              }}
            />
          </div>
        </div>
      ) : (
        <div
          className={`flex w-full items-center gap-2 rounded-lg border border-[#161b2a] bg-[#101a2c]/88 px-2.5 py-1 ${
            align === 'right' ? 'flex-row-reverse' : 'flex-row'
          }`}
          data-testid={`ult-bar-${fighter.slot}`}
        >
          <span
            className={`font-mono text-[10px] font-extrabold whitespace-nowrap ${
              fighter.ultimatePct >= 1 ? 'text-[#ffd452]' : 'text-slate-300'
            }`}
          >
            {fighter.ultimatePct >= 1
              ? fighter.slot === 0
                ? 'ULT [I]'
                : fighter.isAI
                ? 'ULT RDY'
                : 'ULT [5]'
              : `ULT ${Math.floor(fighter.ultimatePct * 100)}%`}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-sm bg-[#0b1220]">
            <div
              className="h-full origin-left transition-transform duration-75"
              style={{
                transform: `scaleX(${fighter.ultimatePct})`,
                backgroundColor: fighter.ultimatePct >= 1 ? '#ffd452' : fighter.accentColor,
              }}
            />
          </div>
        </div>
      )}

      {/* Compact Energy bar for high-power signatures (e.g. Limitless Warp, Furnace: Fuga) */}
      <div
        className={`flex w-full items-center gap-2 rounded-lg border border-[#161b2a] bg-[#0d1626]/86 px-2.5 py-0.5 ${
          align === 'right' ? 'flex-row-reverse' : 'flex-row'
        }`}
        data-testid={`energy-bar-${fighter.slot}`}
      >
        <span className="font-mono text-[9.5px] font-bold whitespace-nowrap text-[#67e8f9]">
          EN {fighter.energy}
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#0b1220]">
          <div
            className="h-full origin-left transition-transform duration-75"
            style={{
              transform: `scaleX(${fighter.energyPct})`,
              backgroundColor: fighter.energy >= 50 ? '#38bdf8' : fighter.energy >= 40 ? '#0ea5e9' : '#64748b',
            }}
          />
        </div>
      </div>

      {/* Live combo counter badge (shown only during active combos >= 2) */}
      {fighter.comboCount >= 2 && (
        <div
          className="flex items-baseline gap-1.5 px-1.5"
          style={{ textShadow: '0 2px 5px rgba(10,16,28,0.95)' }}
          data-testid={`combo-${fighter.slot}`}
        >
          <span
            className="hud-text-stroke-sm font-mono text-2xl font-extrabold tabular-nums text-[#ffd452]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {fighter.comboCount}
          </span>
          <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-white">
            HIT COMBO
          </span>
        </div>
      )}
    </div>
  );
}

function SkillStrip({ fighter, align }: { fighter: HudFighterSnapshot; align: 'left' | 'right' }) {
  const ultTag =
    fighter.ultimateType === 'domain'
      ? 'DOMAIN'
      : fighter.ultimateType === 'transform'
      ? 'MORPH'
      : 'AIM';
  const nameCls = fighter.transformPct > 0 ? 'text-[#fde047] font-bold' : '';
  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg border border-[#161b2a]/80 bg-[#101a2c]/78 px-2.5 py-1 text-[10px] font-medium text-slate-200 ${
        align === 'right' ? 'justify-end' : 'justify-start'
      }`}
      data-testid={`skills-${fighter.slot}`}
    >
      <span className={`${nameCls} ${fighter.skillEnergyCosts.nsig > fighter.energy ? 'opacity-45' : ''}`}>
        <strong className="font-mono text-[#ffd452]">K</strong> {fighter.skills.nsig}
        {fighter.skillEnergyCosts.nsig > 0 && (
          <span className="ml-1 font-mono text-[9px] text-[#67e8f9]">{fighter.skillEnergyCosts.nsig}E</span>
        )}
      </span>
      <span className={`${nameCls} ${fighter.skillEnergyCosts.ssig > fighter.energy ? 'opacity-45' : ''}`}>
        <strong className="font-mono text-[#ffd452]">→K</strong> {fighter.skills.ssig}
        {fighter.skillEnergyCosts.ssig > 0 && (
          <span className="ml-1 font-mono text-[9px] text-[#67e8f9]">{fighter.skillEnergyCosts.ssig}E</span>
        )}
      </span>
      <span className={`${nameCls} ${fighter.skillEnergyCosts.dsig > fighter.energy ? 'opacity-45' : ''}`}>
        <strong className="font-mono text-[#ffd452]">↓K</strong> {fighter.skills.dsig}
        {fighter.skillEnergyCosts.dsig > 0 && (
          <span className="ml-1 font-mono text-[9px] text-[#67e8f9]">{fighter.skillEnergyCosts.dsig}E</span>
        )}
      </span>
      <span className={`${nameCls} ${fighter.skillEnergyCosts.asig > fighter.energy ? 'opacity-45' : ''}`}>
        <strong className="font-mono text-[#67e8f9]">Air K</strong> {fighter.skills.asig}
        {fighter.skillEnergyCosts.asig > 0 && (
          <span className="ml-1 font-mono text-[9px] text-[#67e8f9]">{fighter.skillEnergyCosts.asig}E</span>
        )}
      </span>
      <span className="border-l border-white/15 pl-2.5">
        <strong className="font-mono text-[#c084fc]">{fighter.slot === 0 ? 'I' : '5'}</strong>{' '}
        {fighter.ultimateName}{' '}
        <span className="font-mono text-[9px] text-slate-400">[{ultTag}]</span>
      </span>
    </div>
  );
}

export function GameHud({ hud, onTogglePause, onToggleMute, onRestart }: GameHudProps) {
  const isTraining = hud.mode === 'training';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 md:p-4">
      {/* Top perimeter HUD strip — central arena remains >= 85% open */}
      <div className="flex items-start justify-between gap-3">
        <FighterPlate fighter={hud.fighters[0]} align="left" isTraining={isTraining} />

        {/* Center match clock + utility icon buttons */}
        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          <div className="rounded-lg border-2 border-[#161b2a] bg-[#162135]/90 px-4 py-1 text-center shadow-[0_3px_0_rgba(22,27,42,0.9)]">
            <div className="font-mono text-lg font-bold leading-tight tabular-nums text-white">
              {isTraining ? 'TRAINING' : formatClock(hud.timeRemaining)}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border-2 border-[#161b2a] bg-[#162135]/90 text-slate-100 hover:bg-[#233352]"
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart match"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border-2 border-[#161b2a] bg-[#162135]/90 text-slate-100 hover:bg-[#233352]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause match"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border-2 border-[#161b2a] bg-[#162135]/90 text-slate-100 hover:bg-[#233352]"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>

        <FighterPlate fighter={hud.fighters[1]} align="right" isTraining={isTraining} />
      </div>

      {/* Transient countdown numeral (3, 2, 1) */}
      {hud.countdown > 0 && hud.screen === 'playing' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className="hud-text-stroke font-mono text-8xl font-extrabold tabular-nums text-[#ffd452]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {hud.countdown}
          </div>
        </div>
      )}

      {/* Subtle bottom perimeter active-character skill hint strips */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <SkillStrip fighter={hud.fighters[0]} align="left" />
        {isTraining && (
          <div
            className="text-[11px] font-medium text-white/90"
            style={{ textShadow: '0 1px 3px rgba(10,16,28,0.95)' }}
          >
            R Reset · U Swap Form · Esc Pause
          </div>
        )}
        <SkillStrip fighter={hud.fighters[1]} align="right" />
      </div>
    </div>
  );
}
