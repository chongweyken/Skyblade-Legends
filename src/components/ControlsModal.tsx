import { X } from 'lucide-react';
import { ANIME_DUOS, CHARACTER_FORMS } from '../game/roster';

interface ControlsModalProps {
  onClose: () => void;
}

const PASSIVE_ENTRIES = Object.values(ANIME_DUOS).flatMap((duo) =>
  duo.forms.map((formId) => {
    const form = CHARACTER_FORMS[formId];
    return {
      id: form.id,
      name: form.name,
      anime: duo.animeTitle,
      passiveName: form.passiveName,
      passiveDesc: form.passiveDesc,
      accent: form.palette.accent,
    };
  })
);

export function ControlsModal({ onClose }: ControlsModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0f172a]/76 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Controls guide"
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border-2 border-[#161b2a] bg-[#162238] p-6 shadow-[0_8px_0_#0f172a]"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2
            className="text-2xl font-extrabold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Controls, Passives &amp; Core Mechanics
          </h2>
          <button
            type="button"
            aria-label="Close controls guide"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-2 border-[#161b2a] bg-[#243452] text-slate-100 hover:bg-[#32466b]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
          <div>
            <div className="mb-2 font-mono text-xs font-bold text-[#38bdf8]">
              Player 1 (and Solo vs AI)
            </div>
            <dl className="space-y-1.5 text-slate-200">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Move / Aim</dt>
                <dd className="font-mono font-bold text-white">WASD (or Arrows in 1P)</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Jump / Double Jump</dt>
                <dd className="font-mono font-bold text-white">W / Space</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Signature / Air Sig</dt>
                <dd className="font-mono font-bold text-white">K / J / G / X</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Recovery / Ground Pound</dt>
                <dd className="font-mono font-bold text-white">Air ↑K / ↓K</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Dash / Dodge / GC</dt>
                <dd className="font-mono font-bold text-white">L / Shift / C</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Tag Swap / Transform</dt>
                <dd className="font-mono font-bold text-white">U / E / V</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#ffd452]">Ultimate / Domain</dt>
                <dd className="font-mono font-bold text-[#ffd452]">I / O / Q</dd>
              </div>
            </dl>
          </div>

          <div>
            <div className="mb-2 font-mono text-xs font-bold text-[#fb7185]">
              Player 2 (2P Local Shared Keyboard)
            </div>
            <dl className="space-y-1.5 text-slate-200">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Move / Aim</dt>
                <dd className="font-mono font-bold text-white">Arrow Keys</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Jump / Double Jump</dt>
                <dd className="font-mono font-bold text-white">Up Arrow</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Signature / Air Sig</dt>
                <dd className="font-mono font-bold text-white">2 / 1 / N / B</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Recovery / Ground Pound</dt>
                <dd className="font-mono font-bold text-white">Air ↑2 / ↓2</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Dash / Dodge / GC</dt>
                <dd className="font-mono font-bold text-white">3 / Numpad 3 / Shift</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-300">Tag Swap / Transform</dt>
                <dd className="font-mono font-bold text-white">4 / Numpad 4 / H</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#ffd452]">Ultimate / Domain</dt>
                <dd className="font-mono font-bold text-[#ffd452]">5 / Numpad 5 / Y</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/10 pt-4 text-xs text-slate-200 sm:grid-cols-3">
          <div>
            <strong className="text-[#ffd452]">Ultimates (100%, press I / 5):</strong> Only{' '}
            <span className="font-semibold text-white">Domains</span> (Gojo, Sukuna) are sure-hit.{' '}
            <span className="font-semibold text-white">Aimed Ultimates</span> steer with WASD/Arrows
            and can be dodged. Naruto &amp; Nezuko{' '}
            <span className="font-semibold text-white">Transform</span> with boosted speed, damage
            &amp; changed skills.
          </div>
          <div>
            <strong className="text-[#67e8f9]">Energy (EN, max 100):</strong> Refills over time and
            on hit. Heavy signatures consume Energy—Gojo&apos;s{' '}
            <span className="font-semibold text-white">Limitless Warp (Air K)</span> costs 40 EN,
            and Sukuna&apos;s{' '}
            <span className="font-semibold text-white">Furnace: Fuga (↓K)</span> costs 50 EN.
          </div>
          <div>
            <strong className="text-[#fb7185]">Signature Combos:</strong> Mix pull, teleport,
            multi-hit barrage, and beam signatures—starters cancel smoothly into follow-up
            signatures or Tag Swaps (<span className="font-mono text-white">U / 4</span>).
          </div>
        </div>

        <div className="mt-5 border-t border-white/10 pt-4">
          <div className="mb-2.5 font-mono text-xs font-bold uppercase tracking-wide text-[#5ce1e6]">
            Fighter Passives (All 10)
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PASSIVE_ENTRIES.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border border-white/10 bg-[#101a2c] px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{entry.name}</span>
                  <span
                    className="font-mono text-[10px] font-bold uppercase"
                    style={{ color: entry.accent }}
                  >
                    {entry.passiveName}
                  </span>
                </div>
                <p className="mt-0.5 leading-snug text-slate-300">{entry.passiveDesc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border-2 border-[#161b2a] bg-[#ffd452] px-5 py-2 text-sm font-bold text-[#161b2a] shadow-[0_3px_0_#0f172a] hover:bg-[#ffe078]"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
