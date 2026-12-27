import { Play, RotateCcw, Home, Users } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onOpenSelect: () => void;
  onTitle: () => void;
}

export function StatusModal({
  hud,
  onResume,
  onRestart,
  onOpenSelect,
  onTitle,
}: StatusModalProps) {
  if (hud.screen === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f172a]/68 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Match paused"
          className="w-full max-w-sm rounded-xl border-2 border-[#161b2a] bg-[#162238] p-6 text-center shadow-[0_6px_0_#0f172a]"
        >
          <h2
            className="hud-text-stroke-sm text-3xl font-extrabold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Paused
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-300">
            {hud.stageName} · {hud.mode === '2p' ? '2P Local' : hud.mode === 'training' ? 'Training' : '1P vs AI'}
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-[#161b2a] bg-[#ffd452] px-5 py-2.5 text-sm font-bold text-[#161b2a] shadow-[0_3px_0_#0f172a] hover:bg-[#ffe078]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Resume
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-[#161b2a] bg-[#243452] px-5 py-2.5 text-sm font-bold text-white shadow-[0_3px_0_#0f172a] hover:bg-[#2f4369]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Restart Match
            </button>
            <button
              type="button"
              onClick={onOpenSelect}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-[#161b2a] bg-[#243452] px-5 py-2.5 text-sm font-bold text-white shadow-[0_3px_0_#0f172a] hover:bg-[#2f4369]"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              Change Fighters
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-[#161b2a] bg-[#1a253b] px-5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-[#243452]"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.screen === 'gameover') {
    const p1 = hud.fighters[0];
    const p2 = hud.fighters[1];
    const isDraw = hud.winnerSlot === -1;
    const winner = hud.winnerSlot === 0 ? hud.fighters[0] : hud.winnerSlot === 1 ? hud.fighters[1] : null;
    const titleText = isDraw
      ? 'Draw!'
      : hud.winnerSlot === 0
      ? `${winner!.name} Wins!`
      : hud.mode === '2p'
      ? `${winner!.name} Wins!`
      : 'Defeated';

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f172a]/72 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Match results"
          className="w-full max-w-lg rounded-xl border-2 border-[#161b2a] bg-[#162238] p-6 shadow-[0_8px_0_#0f172a]"
        >
          <div className="flex flex-col items-center text-center">
            {winner && (
              <div
                className="relative mb-3 h-20 w-20 overflow-hidden rounded-xl border-2 bg-[#101a2c] shadow-[0_4px_0_#0f172a]"
                style={{ borderColor: winner.slot === 0 ? '#38bdf8' : '#fb7185' }}
              >
                <img
                  src={winner.duoPortraitUrl}
                  alt={winner.name}
                  referrerPolicy="no-referrer"
                  className={`absolute top-0 h-full w-[200%] max-w-none object-cover object-top ${
                    winner.portraitSide === 'left' ? 'left-0' : '-left-full'
                  }`}
                />
              </div>
            )}
            <h2
              className="hud-text-stroke-sm text-4xl font-extrabold text-[#ffd452]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {titleText}
            </h2>
            <p className="mt-1 text-xs font-medium text-slate-300">
              {hud.stageName} · Match Time {Math.floor(hud.matchElapsed / 60)}:
              {String(hud.matchElapsed % 60).padStart(2, '0')}
            </p>
          </div>

          {/* Match stats comparison table */}
          <div className="mt-5 grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-[#101a2c] p-3 text-center font-mono text-xs tabular-nums">
            <div className="font-bold text-[#38bdf8]">{p1.name} (P1)</div>
            <div className="text-slate-400">Stat</div>
            <div className="font-bold text-[#fb7185]">
              {p2.name} ({p2.isAI ? 'CPU' : 'P2'})
            </div>

            <div className="text-white">{p1.stocks}</div>
            <div className="text-slate-400">Stocks Left</div>
            <div className="text-white">{p2.stocks}</div>

            <div className="text-white">{p1.kosScored}</div>
            <div className="text-slate-400">KOs</div>
            <div className="text-white">{p2.kosScored}</div>

            <div className="text-white">{p1.damageDealt}</div>
            <div className="text-slate-400">Damage</div>
            <div className="text-white">{p2.damageDealt}</div>

            <div className="text-white">{p1.sigHitsLanded}</div>
            <div className="text-slate-400">Sig Hits</div>
            <div className="text-white">{p2.sigHitsLanded}</div>

            <div className="text-white">{p1.maxCombo}</div>
            <div className="text-slate-400">Max Combo</div>
            <div className="text-white">{p2.maxCombo}</div>

            <div className="text-white">{p1.swapsPerformed}</div>
            <div className="text-slate-400">Form Swaps</div>
            <div className="text-white">{p2.swapsPerformed}</div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-[#161b2a] bg-[#e63e45] px-6 py-2.5 text-sm font-bold text-white shadow-[0_3px_0_#0f172a] hover:bg-[#f04a51]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Rematch
            </button>
            <button
              type="button"
              onClick={onOpenSelect}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-[#161b2a] bg-[#243452] px-5 py-2.5 text-sm font-bold text-white shadow-[0_3px_0_#0f172a] hover:bg-[#2f4369]"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              Fighters
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-[#161b2a] bg-[#1a253b] px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-[#243452]"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
