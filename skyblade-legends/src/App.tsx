import { useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/engine';
import type { HudSnapshot, MatchConfig } from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { CharacterSelect } from './components/CharacterSelect';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { ControlsModal } from './components/ControlsModal';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [config, setConfig] = useState<MatchConfig>({
    mode: '1p',
    p1Anime: 'jjk',
    p2Anime: 'naruto',
    stageId: 'torii',
    aiDifficulty: 'rookie',
    stocks: 3,
  });
  const [showControls, setShowControls] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(canvas, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
    });
    engineRef.current = engine;
    engine.start();

    // Support ?autostart=1 to jump straight into a match for quick play/testing
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startMatch(undefined, false);
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleChangeConfig = (partial: Partial<MatchConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.setConfig(partial);
      return next;
    });
  };

  const handleStartMatch = () => {
    setShowControls(false);
    engineRef.current?.startMatch(config);
    canvasRef.current?.focus();
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#16304c]">
      {/* Isolated full-bleed Canvas2D viewport — never re-mounted on HUD updates */}
      <canvas
        ref={canvasRef}
        tabIndex={0}
        data-testid="game-canvas"
        aria-label="Skyblade Legends fighting arena"
        className="h-full w-full outline-none"
      />

      {hud?.screen === 'title' && (
        <TitleScreen
          onQuickPlay={handleStartMatch}
          onOpenSelect={() => engineRef.current?.openSelect()}
          onOpenControls={() => setShowControls(true)}
        />
      )}

      {hud?.screen === 'select' && (
        <CharacterSelect
          config={config}
          onChangeConfig={handleChangeConfig}
          onStartMatch={handleStartMatch}
          onBack={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud && (hud.screen === 'playing' || hud.screen === 'paused') && (
        <GameHud
          hud={hud}
          onTogglePause={() => engineRef.current?.togglePause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onRestart={handleStartMatch}
        />
      )}

      {hud && (hud.screen === 'paused' || hud.screen === 'gameover') && (
        <StatusModal
          hud={hud}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={handleStartMatch}
          onOpenSelect={() => engineRef.current?.openSelect()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {showControls && <ControlsModal onClose={() => setShowControls(false)} />}
    </main>
  );
}
