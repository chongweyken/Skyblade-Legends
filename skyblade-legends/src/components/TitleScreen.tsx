import { Play, Users, BookOpen } from 'lucide-react';

interface TitleScreenProps {
  onQuickPlay: () => void;
  onOpenSelect: () => void;
  onOpenControls: () => void;
}

export function TitleScreen({
  onQuickPlay,
  onOpenSelect,
  onOpenControls,
}: TitleScreenProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-14">
      <div className="mt-6 max-w-xl pointer-events-auto">
        {/* Bespoke inline SVG crest & display title lockup */}
        <div className="mb-5">
          <svg
            viewBox="0 0 460 128"
            className="w-full max-w-[430px]"
            role="img"
            aria-label="Skyblade Legends"
          >
            {/* Crossed katana accent crest behind wordmark */}
            <path
              d="M14 26 L68 10 L108 18 L52 34 Z"
              fill="#5ce1e6"
              stroke="#161b2a"
              strokeWidth="4"
            />
            <path
              d="M18 36 L142 8 L156 16 L32 42 Z"
              fill="#f5f8fc"
              stroke="#161b2a"
              strokeWidth="3.5"
            />
            <path
              d="M6 106 L310 106 L296 116 L2 116 Z"
              fill="#d93848"
              stroke="#161b2a"
              strokeWidth="3.5"
            />
            {/* Main crisp cel-shaded wordmark with offset solid shadow */}
            <text
              x="12"
              y="97"
              fill="#161b2a"
              fontFamily="Bricolage Grotesque, system-ui, sans-serif"
              fontWeight="800"
              fontSize="74"
              letterSpacing="-2"
            >
              SKYBLADE
            </text>
            <text
              x="8"
              y="92"
              fill="#f8fafc"
              stroke="#161b2a"
              strokeWidth="12"
              paintOrder="stroke fill"
              fontFamily="Bricolage Grotesque, system-ui, sans-serif"
              fontWeight="800"
              fontSize="74"
              letterSpacing="-2"
            >
              SKYBLADE
            </text>
            <text
              x="318"
              y="115"
              fill="#ffd452"
              stroke="#161b2a"
              strokeWidth="6"
              paintOrder="stroke fill"
              fontFamily="Bricolage Grotesque, system-ui, sans-serif"
              fontWeight="800"
              fontSize="24"
              letterSpacing="2"
            >
              LEGENDS
            </text>
          </svg>
        </div>

        <p
          className="mb-8 max-w-md text-[15px] leading-relaxed font-medium text-slate-100"
          style={{ textShadow: '0 2px 6px rgba(10,16,28,0.85)' }}
        >
          Fast anime platform duels across 5 iconic duos. Tap Swap to transform mid-fight, unleash 40 signature skills, and chain combo cancels past the clouds.
        </p>

        {/* Primary & secondary menu actions (<= 3 total) */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onQuickPlay();
            }}
            className="inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg border-2 border-[#161b2a] bg-[#e63e45] px-7 py-3.5 text-base font-bold text-white shadow-[0_4px_0_#161b2a] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#f04a51] active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd452]"
          >
            <Play className="h-5 w-5 fill-current" aria-hidden="true" />
            Play
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSelect();
            }}
            className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border-2 border-[#161b2a] bg-[#f8fafc] px-5 py-3.5 text-base font-bold text-[#161b2a] shadow-[0_4px_0_#161b2a] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#e8eff7] active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd452]"
          >
            <Users className="h-5 w-5" aria-hidden="true" />
            Fighters
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenControls();
            }}
            className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border-2 border-[#161b2a] bg-[#1b273d]/90 px-5 py-3.5 text-base font-semibold text-slate-100 shadow-[0_4px_0_#161b2a] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#263552] active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd452]"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Controls
          </button>
        </div>
      </div>

      {/* Single flat, borderless control hint line in bottom safe margin */}
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium tracking-wide text-slate-100/95"
        style={{ textShadow: '0 1px 4px rgba(10,16,28,0.95)' }}
      >
        <span>WASD Move</span>
        <span aria-hidden="true">·</span>
        <span>Space Jump</span>
        <span aria-hidden="true">·</span>
        <span>K / J Signature</span>
        <span aria-hidden="true">·</span>
        <span>Air K Air Sig</span>
        <span aria-hidden="true">·</span>
        <span>L Dash / Dodge</span>
        <span aria-hidden="true">·</span>
        <span>U Swap Form</span>
        <span aria-hidden="true">·</span>
        <span className="text-[#ffd452]">I Ultimate</span>
      </div>
    </div>
  );
}
