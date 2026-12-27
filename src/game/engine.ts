import type {
  ActiveAttack,
  ActiveUltimate,
  AnimeId,
  Callout,
  FighterState,
  GameMode,
  GameScreen,
  HudSnapshot,
  InputState,
  KoEffect,
  MatchConfig,
  Projectile,
  StageDefinition,
} from './types';
import { PHYSICS, WORLD_HEIGHT, WORLD_WIDTH } from './types';
import { ANIME_DUOS, CHARACTER_FORMS, getMoveDefinition, STAGES } from './roster';
import {
  calculateHitstun,
  calculateKnockback,
  calculateLaunchVelocity,
  checkBlastZone,
  evaluateWinner,
  gainUltimateMeter,
  getAttackHitbox,
  getAttackMultiplier,
  getComboDamageMultiplier,
  getDamageTier,
  getDamageTierColor,
  getDefenseMultiplier,
  getDexSpeedScale,
  getFighterHurtbox,
  getMaxMoveSpeed,
  getPassiveDamageMultiplier,
  getPassiveKnockbackScale,
  getPlatformRectAtTime,
  rectsOverlap,
  resolveMoveId,
  stepWallSlip,
  toggleFormIndex,
} from './rules';
import { computeAIInput } from './ai';
import { SoundEngine } from './audio';
import {
  type AmbientPetal,
  type CameraState,
  GameRenderer,
  type Particle,
} from './renderer';

const MAX_PARTICLES = 420;
const GLOBAL_DAMAGE_SCALE = 0.58;
const TRANSFORM_DAMAGE_MULT = 1.28;

const EMPTY_INPUT: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  lightPressed: false,
  heavyPressed: false,
  dodgePressed: false,
  swapPressed: false,
  ultimatePressed: false,
};

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer: GameRenderer;
  public audio: SoundEngine;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private resizeObserver: ResizeObserver | null = null;
  private viewportW = WORLD_WIDTH;
  private viewportH = WORLD_HEIGHT;

  private screen: GameScreen = 'title';
  private config: MatchConfig = {
    mode: '1p',
    p1Anime: 'jjk',
    p2Anime: 'naruto',
    stageId: 'torii',
    aiDifficulty: 'rookie',
    stocks: 3,
  };
  private stage: StageDefinition = STAGES.torii;
  private fighters: [FighterState, FighterState];
  private projectiles: Projectile[] = [];
  private koEffects: KoEffect[] = [];
  private callouts: Callout[] = [];
  private particles: Particle[] = [];
  private particleCursor = 0;
  private petals: AmbientPetal[] = [];
  private activeUltimate: ActiveUltimate | null = null;

  private camera: CameraState = { x: 435, y: 395, zoom: 0.86, trauma: 0 };
  private time = 0;
  private matchElapsed = 0;
  private timeRemaining: number = PHYSICS.matchDuration;
  private countdown = 0;
  private lastCountdownInt = 0;
  private hitstopTimer = 0;
  private nextEntityId = 1;
  private winnerSlot: 0 | 1 | -1 = -1;
  private endBeatTimer = 0;
  private hudThrottleTimer = 0;

  private aiState = [
    { actionCooldown: 0.3, jumpCooldown: 0.4 },
    { actionCooldown: 0.35, jumpCooldown: 0.45 },
  ];

  private keysHeld = new Set<string>();
  private keysJustPressed = new Set<string>();

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.renderer = new GameRenderer();
    this.audio = new SoundEngine();
    this.callbacks = callbacks;

    this.initParticlePool();
    this.initAmbientPetals('torii');
    this.fighters = [
      this.createFighter(0, 'jjk', true, 'rival', 3),
      this.createFighter(1, 'naruto', true, 'rival', 3),
    ];
    this.attachListeners();
    this.updateCanvasSize();
    this.emitHud();
  }

  private initParticlePool(): void {
    this.particles = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        color: '#ffffff',
        alpha: 1,
        life: 0,
        maxLife: 1,
        gravity: 0,
        kind: 'circle',
        rot: 0,
        vrot: 0,
      });
    }
  }

  private initAmbientPetals(stageId: StageDefinition['id']): void {
    const colors =
      stageId === 'shrine'
        ? ['#a7f3d0', '#e0f2fe', '#7dd3fc']
        : stageId === 'rooftop'
        ? ['#f8fafc', '#fde68a', '#bae6fd']
        : ['#ffd1dc', '#ffb3c6', '#ffe4ec'];
    this.petals = [];
    for (let i = 0; i < 24; i++) {
      this.petals.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * WORLD_HEIGHT,
        vx: -28 - Math.random() * 26,
        vy: 16 + Math.random() * 22,
        size: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 3,
        color: colors[i % colors.length],
      });
    }
  }

  private createFighter(
    slot: 0 | 1,
    animeId: AnimeId,
    isAI: boolean,
    aiDifficulty: MatchConfig['aiDifficulty'],
    maxStocks: number
  ): FighterState {
    const spawn = this.stage.spawns[slot];
    const duo = ANIME_DUOS[animeId];
    const scarf = [];
    for (let i = 0; i < 5; i++) {
      scarf.push({ x: spawn.x - i * 8, y: spawn.y - 44, px: spawn.x - i * 8, py: spawn.y - 44 });
    }
    return {
      slot,
      animeId,
      formIndex: 0,
      formId: duo.forms[0],
      isAI,
      aiDifficulty,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: slot === 0 ? 1 : -1,
      w: 38,
      h: 64,
      grounded: false,
      onPlatformId: null,
      wallDir: 0,
      wallTouches: 0,
      wallSlipWarning: 0,
      wallSlipLocked: false,
      coyoteTimer: 0,
      dropThroughTimer: 0,
      airOptionsLeft: PHYSICS.maxAirOptions,
      jumpsUsed: 0,
      fastFalling: false,
      damage: 0,
      stocks: maxStocks,
      maxStocks,
      hitstunTimer: 0,
      hitFlashTimer: 0,
      invulnTimer: 0,
      respawnTimer: 0,
      attack: null,
      swapCooldown: 0,
      swapFlashTimer: 0,
      swapsPerformed: 0,
      ultimateMeter: PHYSICS.ultimateStart,
      energy: PHYSICS.energyStart,
      transformTimer: 0,
      transformMaxTimer: 0,
      transformKind: null,
      flying: false,
      armorActive: false,
      comboCount: 0,
      comboTimer: 0,
      maxCombo: 0,
      comboHintText: '',
      dodgeTimer: 0,
      dodgeCooldown: 0,
      dodgeDirX: 0,
      dodgeDirY: 0,
      dashTimer: 0,
      isSpotDodge: false,
      gcWindowTimer: 0,
      chaseDodgesLeft: 0,
      chaseDodgeWindow: 0,
      jumpBuffer: 0,
      lightBuffer: 0,
      heavyBuffer: 0,
      dodgeBuffer: 0,
      swapBuffer: 0,
      ultimateBuffer: 0,
      scaleX: 1,
      scaleY: 1,
      runCycle: 0,
      idlePhase: Math.random() * Math.PI * 2,
      blinkTimer: 0,
      scarf,
      afterimages: [],
      damageDealt: 0,
      kosScored: 0,
      hitsLanded: 0,
      sigHitsLanded: 0,
    };
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.detachListeners();
  }

  public setConfig(partial: Partial<MatchConfig>): void {
    this.config = { ...this.config, ...partial };
    if (partial.stageId) {
      this.stage = STAGES[this.config.stageId];
      this.initAmbientPetals(this.stage.id);
    }
    this.emitHud();
  }

  public openSelect(): void {
    this.audio.unlock();
    this.screen = 'select';
    document.body.dataset.state = 'title';
    this.emitHud();
  }

  public returnToTitle(): void {
    this.screen = 'title';
    document.body.dataset.state = 'title';
    this.stage = STAGES[this.config.stageId];
    this.resetWorldEntities();
    this.fighters = [
      this.createFighter(0, this.config.p1Anime, true, 'rival', 3),
      this.createFighter(1, this.config.p2Anime, true, 'rival', 3),
    ];
    this.camera = { x: 435, y: 395, zoom: 0.86, trauma: 0 };
    this.emitHud();
  }

  public startMatch(overrideConfig?: Partial<MatchConfig>, fromUserGesture = true): void {
    if (fromUserGesture) this.audio.unlock();
    if (overrideConfig) {
      this.config = { ...this.config, ...overrideConfig };
    }
    this.stage = STAGES[this.config.stageId];
    this.initAmbientPetals(this.stage.id);
    this.resetWorldEntities();

    const p2IsAI = this.config.mode !== '2p';
    const stocks = this.config.mode === 'training' ? 99 : this.config.stocks;
    this.fighters = [
      this.createFighter(0, this.config.p1Anime, false, this.config.aiDifficulty, stocks),
      this.createFighter(1, this.config.p2Anime, p2IsAI, this.config.aiDifficulty, stocks),
    ];
    this.matchElapsed = 0;
    this.timeRemaining = PHYSICS.matchDuration;
    this.countdown = this.config.mode === 'training' ? 0 : 1.8;
    this.lastCountdownInt = Math.ceil(this.countdown);
    this.winnerSlot = -1;
    this.endBeatTimer = 0;
    this.keysHeld.clear();
    this.keysJustPressed.clear();
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  public togglePause(): void {
    if (this.screen === 'playing') {
      this.screen = 'paused';
      document.body.dataset.state = 'paused';
      this.keysHeld.clear();
      this.keysJustPressed.clear();
      this.emitHud();
    } else if (this.screen === 'paused') {
      this.screen = 'playing';
      document.body.dataset.state = 'playing';
      this.keysHeld.clear();
      this.keysJustPressed.clear();
      this.emitHud();
    }
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  public resetTrainingDummy(): void {
    if (this.config.mode !== 'training') return;
    const dummy = this.fighters[1];
    dummy.damage = 0;
    dummy.energy = PHYSICS.energyMax;
    dummy.x = this.stage.spawns[1].x;
    dummy.y = this.stage.spawns[1].y;
    dummy.vx = 0;
    dummy.vy = 0;
    dummy.hitstunTimer = 0;
    this.addCallout('RESET', dummy.x, dummy.y - 80, '#fde047', 0.9);
    this.emitHud();
  }

  private resetWorldEntities(): void {
    this.projectiles = [];
    this.koEffects = [];
    this.callouts = [];
    this.activeUltimate = null;
    this.hitstopTimer = 0;
    this.camera = { x: WORLD_WIDTH * 0.5, y: 400, zoom: 1.0, trauma: 0 };
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.audio.unlock();
    if (e.repeat) return;

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.screen === 'playing' || this.screen === 'paused') {
        this.togglePause();
      }
      return;
    }
    if (code === 'KeyR' && (this.screen === 'playing' || this.screen === 'paused')) {
      if (this.config.mode === 'training') this.resetTrainingDummy();
      else this.startMatch();
      return;
    }
    if (this.screen === 'title' && (code === 'Enter' || code === 'Space')) {
      this.startMatch();
      return;
    }
    if (!this.keysHeld.has(code)) this.keysJustPressed.add(code);
    this.keysHeld.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onBlur = (): void => {
    this.keysHeld.clear();
    this.keysJustPressed.clear();
  };

  private attachListeners(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onBlur);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
      this.resizeObserver.observe(this.canvas);
    }
  }

  private detachListeners(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onBlur);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  private updateCanvasSize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const h = Math.max(240, Math.floor(rect.height || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.viewportW = w;
    this.viewportH = h;
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private readPlayerInput(slot: 0 | 1): InputState {
    const h = this.keysHeld;
    const j = this.keysJustPressed;
    const single = this.config.mode !== '2p';

    if (slot === 0) {
      const left = h.has('KeyA') || (single && h.has('ArrowLeft'));
      const right = h.has('KeyD') || (single && h.has('ArrowRight'));
      const up = h.has('KeyW') || (single && h.has('ArrowUp'));
      const down = h.has('KeyS') || (single && h.has('ArrowDown'));
      const jumpHeld = up || h.has('Space');
      const jumpPressed = j.has('KeyW') || j.has('Space') || (single && j.has('ArrowUp'));
      const lightPressed = false;
      const heavyPressed =
        j.has('KeyK') || j.has('KeyG') || j.has('KeyX') || j.has('KeyJ') || j.has('KeyF') || j.has('KeyZ');
      const dodgePressed = j.has('KeyL') || j.has('ShiftLeft') || j.has('KeyC');
      const swapPressed = j.has('KeyU') || j.has('KeyE') || j.has('KeyV');
      const ultimatePressed = j.has('KeyI') || j.has('KeyO') || j.has('KeyQ');
      return { left, right, up, down, jumpHeld, jumpPressed, lightPressed, heavyPressed, dodgePressed, swapPressed, ultimatePressed };
    }

    const left = h.has('ArrowLeft');
    const right = h.has('ArrowRight');
    const up = h.has('ArrowUp');
    const down = h.has('ArrowDown');
    return {
      left,
      right,
      up,
      down,
      jumpHeld: up,
      jumpPressed: j.has('ArrowUp'),
      lightPressed: false,
      heavyPressed:
        j.has('Digit2') || j.has('Numpad2') || j.has('KeyN') || j.has('Digit1') || j.has('Numpad1') || j.has('KeyB'),
      dodgePressed: j.has('Digit3') || j.has('Numpad3') || j.has('ShiftRight'),
      swapPressed: j.has('Digit4') || j.has('Numpad4') || j.has('KeyH'),
      ultimatePressed: j.has('Digit5') || j.has('Numpad5') || j.has('KeyY'),
    };
  }

  private update(dt: number): void {
    this.updateAmbientPetals(dt);
    if (this.screen === 'paused') {
      this.keysJustPressed.clear();
      return;
    }

    this.camera.trauma = Math.max(0, this.camera.trauma - dt * 1.9);
    this.updateParticles(dt);
    this.updateKoEffects(dt);
    this.updateCallouts(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      for (const f of this.fighters) {
        f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
      }
      this.keysJustPressed.clear();
      return;
    }

    if (this.screen === 'select' || this.screen === 'gameover') {
      this.time += dt;
      this.updateCamera(dt);
      this.keysJustPressed.clear();
      return;
    }

    this.time += dt;

    if (this.screen === 'playing' && this.countdown > 0) {
      this.countdown = Math.max(0, this.countdown - dt);
      const curInt = Math.ceil(this.countdown);
      if (curInt !== this.lastCountdownInt && curInt > 0) {
        this.lastCountdownInt = curInt;
        this.audio.playCountdown(false);
        this.emitHud();
      } else if (this.countdown === 0 && this.lastCountdownInt !== 0) {
        this.lastCountdownInt = 0;
        this.audio.playCountdown(true);
        this.addCallout('FIGHT!', WORLD_WIDTH * 0.5, 290, '#ffe052', 1.55);
        this.emitHud();
      }
      this.updateFighterPhysics(this.fighters[0], EMPTY_INPUT, dt);
      this.updateFighterPhysics(this.fighters[1], EMPTY_INPUT, dt);
      this.updateCamera(dt);
      this.keysJustPressed.clear();
      return;
    }

    if (this.screen === 'playing' && this.config.mode !== 'training') {
      this.matchElapsed += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0 && this.endBeatTimer <= 0) {
        this.winnerSlot = evaluateWinner(
          [this.fighters[0].stocks, this.fighters[1].stocks],
          [this.fighters[0].damage, this.fighters[1].damage],
          true
        );
        this.endBeatTimer = 0.55;
      }
    }

    const inputs: [InputState, InputState] = [EMPTY_INPUT, EMPTY_INPUT];
    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i];
      const opp = this.fighters[1 - i];
      if (this.screen === 'title' || f.isAI) {
        const res = computeAIInput(
          {
            self: f,
            opponent: opp,
            stage: this.stage,
            time: this.time,
            difficulty: this.screen === 'title' ? 'rival' : f.aiDifficulty,
            mode:
              this.screen === 'title'
                ? 'attract'
                : this.config.mode === 'training'
                ? 'training'
                : 'match',
            aiTimer: this.time,
            actionCooldown: this.aiState[i].actionCooldown,
            jumpCooldown: this.aiState[i].jumpCooldown,
            homeX: this.stage.spawns[i].x,
            homeY: this.stage.spawns[i].y,
          },
          dt
        );
        inputs[i] = res.input;
        this.aiState[i].actionCooldown = res.nextActionCooldown;
        this.aiState[i].jumpCooldown = res.nextJumpCooldown;
      } else {
        inputs[i] = this.readPlayerInput(f.slot);
      }
    }

    this.keysJustPressed.clear();

    // Active Ultimate / Domain Expansion cinematic & gameplay sequence
    if (this.activeUltimate) {
      this.updateActiveUltimate(dt, inputs);
      this.updateCamera(dt);
      this.hudThrottleTimer += dt;
      if (this.hudThrottleTimer >= 0.08 && this.screen === 'playing') {
        this.hudThrottleTimer = 0;
        this.emitHud();
      }
      return;
    }

    this.updateFighterPhysics(this.fighters[0], inputs[0], dt);
    this.updateFighterPhysics(this.fighters[1], inputs[1], dt);
    this.updateProjectiles(dt);
    this.resolveAttackCollisions();
    this.checkBlastZones();
    this.updateCamera(dt);

    if (this.endBeatTimer > 0) {
      this.endBeatTimer -= dt;
      if (this.endBeatTimer <= 0 && this.screen === 'playing') {
        this.screen = 'gameover';
        document.body.dataset.state = 'gameover';
        this.audio.playVictory();
        this.emitHud();
      }
    }

    this.hudThrottleTimer += dt;
    if (this.hudThrottleTimer >= 0.08 && this.screen === 'playing') {
      this.hudThrottleTimer = 0;
      this.emitHud();
    }
  }

  private startUltimate(caster: FighterState): void {
    const def = CHARACTER_FORMS[caster.formId];
    const target = this.fighters[1 - caster.slot];
    const spec = def.ultimate;
    caster.ultimateMeter = 0;
    caster.attack = null;
    caster.invulnTimer = spec.duration + 0.5;
    caster.flying = false;

    // Only Domain Expansions (sure-hit) trap & interrupt the opponent immediately!
    if (spec.type === 'domain') {
      target.attack = null;
      target.dodgeTimer = 0;
    }

    const dx = target.x - caster.x;
    const dy = target.y - 32 - (caster.y - 32);
    const initialAimAngle = Math.atan2(dy, dx === 0 ? caster.facing : dx);
    const isBajrang = spec.kind === 'bajrang_gun';

    this.activeUltimate = {
      casterSlot: caster.slot,
      animeId: caster.animeId,
      formId: caster.formId,
      spec,
      timer: 0,
      inCutIn: true,
      inAimPhase: false,
      aimAngle: initialAimAngle,
      aimX: isBajrang ? (target.respawnTimer <= 0 ? target.x : WORLD_WIDTH * 0.5) : caster.x,
      aimY: isBajrang ? Math.max(260, Math.min(540, target.respawnTimer <= 0 ? target.y : 470)) : caster.y - 32,
      fired: false,
      hasHitTarget: false,
      ticksDone: 0,
      finished: false,
      facing: dx >= 0 ? 1 : -1,
      originX: caster.x,
      originY: caster.y - 32,
      targetX: target.respawnTimer <= 0 ? target.x : WORLD_WIDTH * 0.5,
      targetY: target.respawnTimer <= 0 ? target.y : 420,
    };

    this.camera.trauma = 0.65;
    this.audio.playUltimate();
    this.spawnRing(caster.x, caster.y - 34, spec.primaryColor, 90);
    this.emitHud();
  }

  private updateActiveUltimate(dt: number, inputs: [InputState, InputState]): void {
    const ult = this.activeUltimate;
    if (!ult) return;
    ult.timer += dt;

    const caster = this.fighters[ult.casterSlot];
    const target = this.fighters[1 - ult.casterSlot];
    const { spec } = ult;

    if (ult.timer < spec.cutInDuration) {
      ult.inCutIn = true;
      ult.inAimPhase = false;
      caster.swapFlashTimer = 0.25;
      return;
    }

    ult.inCutIn = false;
    const activeElapsed = ult.timer - spec.cutInDuration;
    const activeDuration = Math.max(0.25, spec.duration - spec.cutInDuration);

    // 1. Playable Beast / Awakened Transformations (Naruto Baryon Mode & Nezuko Awakened Demon)
    if (spec.type === 'transform') {
      ult.inAimPhase = false;
      if (!ult.fired) {
        ult.fired = true;
        const dur = spec.transformDuration ?? 9.5;
        caster.transformMaxTimer = dur;
        caster.transformTimer = dur;
        caster.transformKind = spec.kind === 'baryon_mode' ? 'baryon' : 'awakened_demon';
        this.spawnRing(caster.x, caster.y - 34, spec.primaryColor, 125);
        this.spawnBurst(caster.x, caster.y - 34, spec.secondaryColor, 26, 'spark');
        this.spawnBurst(caster.x, caster.y - 34, spec.primaryColor, 18, 'ember');
        this.camera.trauma = Math.min(1, this.camera.trauma + 0.55);
        const label = caster.transformKind === 'baryon' ? 'BARYON MODE!' : 'AWAKENED DEMON!';
        this.addCallout(label, caster.x, caster.y - 105, spec.primaryColor, 1.35);

        // Gentle shockwave knockback if target is right next to the caster (no sure-hit damage!)
        if (target.respawnTimer <= 0 && target.invulnTimer <= 0) {
          const dist = Math.hypot(target.x - caster.x, target.y - caster.y);
          if (dist < 150) {
            const pushDir = target.x >= caster.x ? 1 : -1;
            target.vx = pushDir * 360;
            target.vy = -210;
            target.grounded = false;
            target.hitstunTimer = 0.28;
          }
        }
      }
      if (ult.timer >= spec.duration) {
        this.activeUltimate = null;
        this.emitHud();
      }
      return;
    }

    // 2. Sure-Hit Domain Expansions (Gojo Unlimited Void & Sukuna Malevolent Shrine)
    if (spec.type === 'domain') {
      ult.inAimPhase = false;
      ult.fired = true;
      const progress = Math.min(1, activeElapsed / activeDuration);

      if (target.respawnTimer <= 0) {
        ult.targetX = target.x;
        ult.targetY = target.y;
        target.hitstunTimer = 0.35;
        target.vx *= 0.8;
        target.vy *= 0.8;
      }

      const expectedTicks = Math.min(spec.tickCount, Math.floor(progress * spec.tickCount) + 1);
      while (ult.ticksDone < expectedTicks && ult.ticksDone < spec.tickCount) {
        ult.ticksDone++;
        const isFinal = ult.ticksDone >= spec.tickCount;
        if (target.respawnTimer <= 0) {
          const tickDmg = (spec.damage / spec.tickCount) * (isFinal ? 1.3 : 0.94);
          target.damage = Math.min(999, target.damage + tickDmg);
          caster.damageDealt += tickDmg;
          caster.comboCount++;
          caster.comboTimer = PHYSICS.comboWindow;
          if (caster.comboCount > caster.maxCombo) caster.maxCombo = caster.comboCount;
          target.hitFlashTimer = isFinal ? 0.16 : 0.08;
          this.spawnBurst(
            target.x,
            target.y - 32,
            isFinal ? spec.secondaryColor : spec.primaryColor,
            isFinal ? 24 : 10,
            'spark'
          );
          this.spawnRing(target.x, target.y - 32, spec.primaryColor, isFinal ? 88 : 42);
          this.camera.trauma = Math.min(1, this.camera.trauma + (isFinal ? 0.65 : 0.2));
          this.audio.playDomainTick(ult.ticksDone);

          if (isFinal) {
            const kb = calculateKnockback({
              targetDamage: target.damage,
              baseKnockback: spec.baseKnockback,
              knockbackGrowth: spec.knockbackGrowth,
              attackerDef: CHARACTER_FORMS[caster.formId],
              defenderDef: CHARACTER_FORMS[target.formId],
            });
            const vel = calculateLaunchVelocity(kb * 0.92, -32, caster.facing);
            target.vx = vel.vx;
            target.vy = vel.vy;
            target.grounded = false;
            target.hitstunTimer = calculateHitstun(0.5, kb);
            this.audio.playHit(true, target.damage, caster.comboCount);
            this.addCallout(`${spec.name.toUpperCase()}!`, target.x, target.y - 98, spec.primaryColor, 1.35);
            this.hitstopTimer = 0.08;
          }
        }
      }

      if (ult.timer >= spec.duration) {
        this.activeUltimate = null;
        this.checkBlastZones();
        this.emitHud();
      }
      return;
    }

    // 3. Aimed, Dodgeable Ultimates (Sasuke, Luffy, Zoro, Goku, Vegeta, Tanjiro)
    const aimDur = spec.aimDuration ?? 0.9;
    const isBajrang = spec.kind === 'bajrang_gun';
    const isSupernova = spec.kind === 'hakai_supernova';
    const casterInput = inputs[ult.casterSlot];

    // Opponent moves, jumps, and dodges freely during aimed ultimates!
    this.updateFighterPhysics(target, inputs[target.slot], dt);
    this.checkBlastZones();

    if (activeElapsed < aimDur) {
      ult.inAimPhase = true;
      ult.fired = false;
      caster.vx *= 0.84;
      caster.vy *= 0.84;

      if (isBajrang) {
        const moveX = (casterInput.right ? 1 : 0) - (casterInput.left ? 1 : 0);
        if (caster.isAI) {
          const desired = target.respawnTimer <= 0 ? target.x : WORLD_WIDTH * 0.5;
          const diff = desired - ult.aimX;
          const maxStep = 220 * dt;
          ult.aimX += Math.max(-maxStep, Math.min(maxStep, diff));
        } else {
          ult.aimX += moveX * 480 * dt;
        }
        ult.aimX = Math.max(180, Math.min(1100, ult.aimX));
        ult.aimY = Math.max(260, Math.min(540, target.respawnTimer <= 0 ? target.y : 470));
      } else {
        let desiredAngle = ult.aimAngle;
        if (caster.isAI) {
          if (target.respawnTimer <= 0) {
            desiredAngle = Math.atan2(target.y - 32 - (caster.y - 32), target.x - caster.x);
          }
          const turnRate = 1.65 * dt;
          let delta = desiredAngle - ult.aimAngle;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          ult.aimAngle += Math.max(-turnRate, Math.min(turnRate, delta));
        } else {
          const ax = (casterInput.right ? 1 : 0) - (casterInput.left ? 1 : 0);
          const ay = (casterInput.down ? 1 : 0) - (casterInput.up ? 1 : 0);
          if (ax !== 0 || ay !== 0) {
            desiredAngle = Math.atan2(ay, ax);
            const turnRate = 4.2 * dt;
            let delta = desiredAngle - ult.aimAngle;
            while (delta > Math.PI) delta -= Math.PI * 2;
            while (delta < -Math.PI) delta += Math.PI * 2;
            ult.aimAngle += Math.max(-turnRate, Math.min(turnRate, delta));
          }
        }
        caster.facing = Math.cos(ult.aimAngle) >= 0 ? 1 : -1;
        ult.facing = caster.facing;
        ult.originX = caster.x;
        ult.originY = caster.y - 32;
        ult.aimX = caster.x;
        ult.aimY = caster.y - 32;
      }

      if (target.respawnTimer <= 0) {
        ult.targetX = target.x;
        ult.targetY = target.y;
      }
      return;
    }

    // Fire Phase!
    ult.inAimPhase = false;
    const fireElapsed = activeElapsed - aimDur;
    const fireDuration = Math.max(0.45, activeDuration - aimDur);
    const fireProgress = Math.min(1, fireElapsed / fireDuration);

    if (!ult.fired) {
      ult.fired = true;
      ult.originX = caster.x;
      ult.originY = caster.y - 32;
      if (isSupernova) {
        ult.aimX = caster.x;
        ult.aimY = caster.y - 32;
      }
      this.camera.trauma = Math.min(1, this.camera.trauma + 0.52);
      this.audio.playDomainTick(1);
    }

    if (isSupernova) {
      ult.aimX += Math.cos(ult.aimAngle) * 560 * dt;
      ult.aimY += Math.sin(ult.aimAngle) * 560 * dt;
    }

    // Real geometric hit detection (can be dodged with movement, jump, or dodge i-frames!)
    let currentlyHitting = false;
    if (target.respawnTimer <= 0 && target.invulnTimer <= 0) {
      const targetCenterY = target.y - 32;
      if (isBajrang) {
        if (fireProgress >= 0.38) {
          currentlyHitting = Math.abs(target.x - ult.aimX) < 118 && target.y > ult.aimY - 220;
        }
      } else if (isSupernova) {
        currentlyHitting = Math.hypot(target.x - ult.aimX, targetCenterY - ult.aimY) < 95;
      } else {
        // Ray/beam collision along aimAngle
        const dirX = Math.cos(ult.aimAngle);
        const dirY = Math.sin(ult.aimAngle);
        const rx = target.x - ult.originX;
        const ry = targetCenterY - ult.originY;
        const proj = rx * dirX + ry * dirY;
        const perp = Math.abs(rx * -dirY + ry * dirX);
        currentlyHitting = proj >= -20 && proj <= 780 && perp < 72;
      }
    }

    if (currentlyHitting) {
      ult.hasHitTarget = true;
      const expectedTicks = isSupernova || isBajrang
        ? spec.tickCount
        : Math.min(spec.tickCount, Math.floor(fireProgress * spec.tickCount) + 1);

      while (ult.ticksDone < expectedTicks && ult.ticksDone < spec.tickCount) {
        ult.ticksDone++;
        const isFinal = ult.ticksDone >= spec.tickCount;
        const tickDmg = (spec.damage / spec.tickCount) * (isFinal ? 1.25 : 0.92);
        target.damage = Math.min(999, target.damage + tickDmg);
        caster.damageDealt += tickDmg;
        caster.comboCount++;
        caster.comboTimer = PHYSICS.comboWindow;
        if (caster.comboCount > caster.maxCombo) caster.maxCombo = caster.comboCount;
        target.hitFlashTimer = isFinal ? 0.16 : 0.08;
        this.spawnBurst(
          target.x,
          target.y - 32,
          isFinal ? spec.secondaryColor : spec.primaryColor,
          isFinal ? 24 : 10,
          'spark'
        );
        this.spawnRing(target.x, target.y - 32, spec.primaryColor, isFinal ? 88 : 42);
        this.camera.trauma = Math.min(1, this.camera.trauma + (isFinal ? 0.6 : 0.2));
        this.audio.playDomainTick(ult.ticksDone);

        if (isFinal) {
          const kb = calculateKnockback({
            targetDamage: target.damage,
            baseKnockback: spec.baseKnockback,
            knockbackGrowth: spec.knockbackGrowth,
            attackerDef: CHARACTER_FORMS[caster.formId],
            defenderDef: CHARACTER_FORMS[target.formId],
          });
          const angle = isBajrang ? -68 : Math.round((Math.sin(ult.aimAngle) * 35) - 24);
          const launchFacing: 1 | -1 = isBajrang
            ? (target.x >= ult.aimX ? 1 : -1)
            : (Math.cos(ult.aimAngle) >= 0 ? 1 : -1);
          const vel = calculateLaunchVelocity(kb * 0.9, angle, launchFacing);
          target.vx = vel.vx;
          target.vy = vel.vy;
          target.grounded = false;
          target.hitstunTimer = calculateHitstun(0.48, kb);
          this.audio.playHit(true, target.damage, caster.comboCount);
          this.addCallout(`${spec.name.toUpperCase()}!`, target.x, target.y - 98, spec.primaryColor, 1.3);
          this.hitstopTimer = 0.075;
        }
      }
    }

    if (target.respawnTimer <= 0) {
      ult.targetX = target.x;
      ult.targetY = target.y;
    }

    if (ult.timer >= spec.duration) {
      if (!ult.hasHitTarget && target.respawnTimer <= 0) {
        this.addCallout('DODGED!', target.x, target.y - 90, '#67e8f9', 1.15);
      }
      this.activeUltimate = null;
      this.checkBlastZones();
      this.emitHud();
    }
  }

  /** Transform fighter into their anime duo partner! */
  private performFormSwap(f: FighterState): void {
    const duo = ANIME_DUOS[f.animeId];
    f.formIndex = toggleFormIndex(f.formIndex);
    f.formId = duo.forms[f.formIndex];
    const nextDef = CHARACTER_FORMS[f.formId];
    f.swapsPerformed++;
    f.swapFlashTimer = 0.4;
    f.dodgeCooldown = 0;
    f.swapCooldown = PHYSICS.swapCooldown;
    f.invulnTimer = Math.max(f.invulnTimer, 0.25);
    f.ultimateMeter = gainUltimateMeter(f.ultimateMeter, 10);
    f.transformTimer = 0;
    f.transformMaxTimer = 0;
    f.transformKind = null;

    // Emit anime transformation aura & shockwave
    this.spawnRing(f.x, f.y - 34, nextDef.palette.aura, 62);
    this.spawnBurst(f.x, f.y - 34, nextDef.palette.accent, 18, 'spark');
    this.spawnBurst(f.x, f.y - 34, nextDef.palette.aura, 12, 'orb');
    this.camera.trauma = Math.min(1, this.camera.trauma + 0.24);
    this.audio.playSwap();
    this.addCallout(`${nextDef.name.toUpperCase()}!`, f.x, f.y - 96, nextDef.palette.accent, 1.05);

    // Tag Swap burst hits nearby opponent to keep combos alive!
    const opp = this.fighters[1 - f.slot];
    if (opp.respawnTimer <= 0 && Math.hypot(opp.x - f.x, opp.y - f.y) < 115) {
      const swapDmg = 6 * GLOBAL_DAMAGE_SCALE;
      opp.damage += swapDmg;
      f.damageDealt += swapDmg;
      opp.vx = Math.sign(opp.x - f.x || f.facing) * 260;
      opp.vy = -280;
      opp.hitstunTimer = 0.36;
      opp.hitFlashTimer = 0.08;
      f.comboCount++;
      f.comboTimer = PHYSICS.comboWindow;
      if (f.comboCount > f.maxCombo) f.maxCombo = f.comboCount;
    }

    // Canceling an attack into a tag swap clears recovery instantly for partner combos!
    f.attack = null;
    this.emitHud();
  }

  private updateFighterPhysics(f: FighterState, input: InputState, dt: number): void {
    const def = CHARACTER_FORMS[f.formId];

    if (f.respawnTimer > 0) {
      f.respawnTimer = Math.max(0, f.respawnTimer - dt);
      if (f.respawnTimer === 0) {
        const spawn = this.stage.spawns[f.slot];
        f.x = spawn.x;
        f.y = 140;
        f.vx = 0;
        f.vy = 0;
        f.damage = 0;
        f.invulnTimer = PHYSICS.respawnInvuln;
        f.hitstunTimer = 0;
        f.airOptionsLeft = PHYSICS.maxAirOptions;
        f.wallTouches = 0;
        f.wallSlipLocked = false;
        f.wallSlipWarning = 0;
        f.attack = null;
        f.comboCount = 0;
        f.comboTimer = 0;
        f.transformTimer = 0;
        f.transformMaxTimer = 0;
        f.transformKind = null;
        f.energy = PHYSICS.energyMax;
        this.spawnBurst(f.x, f.y, def.palette.aura, 12, 'circle');
      }
      return;
    }

    f.hitstunTimer = Math.max(0, f.hitstunTimer - dt);
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.dodgeCooldown = Math.max(0, f.dodgeCooldown - dt);
    f.swapCooldown = Math.max(0, f.swapCooldown - dt);
    f.swapFlashTimer = Math.max(0, f.swapFlashTimer - dt);
    f.dashTimer = Math.max(0, f.dashTimer - dt);
    f.dropThroughTimer = Math.max(0, f.dropThroughTimer - dt);
    f.gcWindowTimer = Math.max(0, f.gcWindowTimer - dt);
    f.chaseDodgeWindow = Math.max(0, f.chaseDodgeWindow - dt);
    f.coyoteTimer = f.grounded ? PHYSICS.coyoteDuration : Math.max(0, f.coyoteTimer - dt);

    // Active beast / awakened transformation timer & aura embers
    if (f.transformTimer > 0) {
      f.transformTimer = Math.max(0, f.transformTimer - dt);
      if (Math.random() < 0.42) {
        const auraCol = f.transformKind === 'baryon' ? '#f97316' : '#ec4899';
        this.spawnBurst(f.x + (Math.random() - 0.5) * 38, f.y - 14 - Math.random() * 48, auraCol, 1, 'ember');
      }
      if (f.transformTimer === 0) {
        f.transformKind = null;
        f.transformMaxTimer = 0;
        this.emitHud();
      }
    }

    // Ultimate meter passive trickle (paused during active transformation; Kurama boosts +25%)
    const ultGainMult = def.passive === 'cloneSpeed' ? 1.25 : 1.0;
    if (this.screen === 'playing' && f.transformTimer <= 0) {
      f.ultimateMeter = gainUltimateMeter(f.ultimateMeter, dt * 1.45 * ultGainMult);
    }

    // Regenerating Energy for high-power signatures (Gojo Limitless Warp, Sukuna Fuga)
    f.energy = Math.min(PHYSICS.energyMax, f.energy + dt * PHYSICS.energyRegenPerSec);

    // Nezuko's Demon Regeneration passive: slowly heals damage out of hitstun!
    if (def.passive === 'regen' && f.hitstunTimer <= 0 && f.damage > 0) {
      f.damage = Math.max(0, f.damage - dt * 1.2);
    }

    // Super armor indicator for Zoro/counter signatures
    f.armorActive = Boolean(f.attack && f.attack.spec.hasArmor && f.attack.phase !== 'recovery');

    if (f.comboTimer > 0) {
      f.comboTimer = Math.max(0, f.comboTimer - dt);
      if (f.comboTimer === 0) f.comboCount = 0;
    }

    // Input buffers
    f.jumpBuffer = input.jumpPressed ? PHYSICS.bufferDuration : Math.max(0, f.jumpBuffer - dt);
    f.lightBuffer = input.lightPressed ? PHYSICS.bufferDuration : Math.max(0, f.lightBuffer - dt);
    f.heavyBuffer = input.heavyPressed ? PHYSICS.bufferDuration : Math.max(0, f.heavyBuffer - dt);
    f.dodgeBuffer = input.dodgePressed ? PHYSICS.bufferDuration : Math.max(0, f.dodgeBuffer - dt);
    f.swapBuffer = input.swapPressed ? PHYSICS.bufferDuration : Math.max(0, f.swapBuffer - dt);
    f.ultimateBuffer = input.ultimatePressed ? PHYSICS.bufferDuration : Math.max(0, f.ultimateBuffer - dt);

    if (f.chaseDodgeWindow === 0) f.chaseDodgesLeft = 0;

    if (f.blinkTimer > 0) f.blinkTimer = Math.max(0, f.blinkTimer - dt);
    else if (Math.random() < dt * 0.35) f.blinkTimer = 0.11;

    // 0. Cast Ultimate / Domain Expansion when meter hits 100%!
    if (
      f.ultimateBuffer > 0 &&
      f.ultimateMeter >= PHYSICS.ultimateMax &&
      f.hitstunTimer <= 0 &&
      !this.activeUltimate
    ) {
      f.ultimateBuffer = 0;
      this.startUltimate(f);
      return;
    }

    // 1. Instant Tag-Swap Cancel via U / E / V (can even cancel a hit attack into partner combo!)
    const canSwapCancel = !f.attack || f.attack.comboCancelReady;
    if (f.swapBuffer > 0 && f.hitstunTimer <= 0 && f.swapCooldown <= 0 && canSwapCancel) {
      this.performFormSwap(f);
      f.swapBuffer = 0;
    }

    // 3. Active dodge movement & Gravity Cancel
    if (f.dodgeTimer > 0) {
      f.dodgeTimer = Math.max(0, f.dodgeTimer - dt);
      if (!f.isSpotDodge) {
        const blinkBoost = def.passive === 'blink' ? 1.32 : 1.0;
        f.vx = f.dodgeDirX * PHYSICS.dodgeSpeed * blinkBoost;
        f.vy = f.dodgeDirY * PHYSICS.dodgeSpeed * 0.78;
        if (Math.random() < 0.72) {
          f.afterimages.push({
            x: f.x,
            y: f.y,
            facing: f.facing,
            alpha: 0.9,
            color: f.chaseDodgeWindow > 0 ? '#fde047' : def.palette.aura,
          });
        }
      } else {
        f.vx *= 0.78;
        f.vy *= 0.78;
      }

      if (f.isSpotDodge && f.gcWindowTimer > 0 && (f.lightBuffer > 0 || f.heavyBuffer > 0)) {
        const isHeavy = f.heavyBuffer > 0;
        f.dodgeTimer = 0;
        f.isSpotDodge = false;
        f.gcWindowTimer = 0;
        this.startAttack(f, input, isHeavy, true);
        f.lightBuffer = 0;
        f.heavyBuffer = 0;
      }
    }

    // 4. Dodge / Dash trigger
    if (
      f.dodgeBuffer > 0 &&
      f.hitstunTimer <= 0 &&
      f.dodgeTimer <= 0 &&
      (!f.attack || f.attack.phase === 'recovery' || f.attack.comboCancelReady)
    ) {
      const isChase = f.chaseDodgesLeft > 0 && f.chaseDodgeWindow > 0;
      if (isChase || f.dodgeCooldown <= 0) {
        const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const moveY = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        if (isChase) {
          f.chaseDodgesLeft--;
          f.dodgeTimer = 0.16;
          f.invulnTimer = Math.max(f.invulnTimer, 0.18);
          f.isSpotDodge = false;
          const len = Math.hypot(moveX, moveY) || 1;
          f.dodgeDirX = moveX !== 0 || moveY !== 0 ? moveX / len : f.facing;
          f.dodgeDirY = moveX !== 0 || moveY !== 0 ? moveY / len : 0;
          f.dodgeCooldown = 0.14;
          f.attack = null;
          this.audio.playDodge(true);
          this.spawnBurst(f.x, f.y - 30, '#fde047', 7, 'spark');
        } else if (f.grounded && moveX !== 0 && moveY === 0) {
          f.facing = moveX > 0 ? 1 : -1;
          f.vx = f.facing * PHYSICS.dashSpeed;
          f.dashTimer = PHYSICS.dashDuration;
          f.dodgeCooldown = 0.24;
          f.scaleX = 1.24;
          f.scaleY = 0.84;
          this.audio.playDodge(false);
        } else {
          f.dodgeTimer = PHYSICS.dodgeDuration;
          f.invulnTimer = Math.max(f.invulnTimer, PHYSICS.dodgeDuration);
          const waterFlowMult = def.passive === 'waterFlow' ? 0.78 : 1.0;
          f.dodgeCooldown = (f.grounded ? PHYSICS.dodgeCooldownGround : PHYSICS.dodgeCooldownAir) * waterFlowMult;
          if (moveX === 0 && moveY === 0) {
            f.isSpotDodge = true;
            if (!f.grounded) f.gcWindowTimer = PHYSICS.gcWindow;
          } else {
            f.isSpotDodge = false;
            const len = Math.hypot(moveX, moveY) || 1;
            f.dodgeDirX = moveX / len;
            f.dodgeDirY = moveY / len;
          }
          this.audio.playDodge(false);
        }
        f.dodgeBuffer = 0;
      }
    }

    // 5. Start Attack OR Combo-Cancel directly from a connected starter hit!
    const canStartAttack = !f.attack || f.attack.comboCancelReady;
    if (
      f.hitstunTimer <= 0 &&
      f.dodgeTimer <= 0 &&
      canStartAttack &&
      (f.lightBuffer > 0 || f.heavyBuffer > 0)
    ) {
      const isHeavy = f.heavyBuffer > 0;
      const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (moveX !== 0) f.facing = moveX > 0 ? 1 : -1;
      const isComboCancel = Boolean(f.attack && f.attack.comboCancelReady);
      this.startAttack(f, input, isHeavy, false, isComboCancel);
      f.lightBuffer = 0;
      f.heavyBuffer = 0;
    }

    if (f.attack) {
      this.updateActiveAttack(f, dt);
    }

    // 6. Horizontal movement (boosted while transformed!)
    const maxSpeed = getMaxMoveSpeed(def) * (f.transformTimer > 0 ? 1.18 : 1.0);
    if (f.hitstunTimer <= 0 && f.dodgeTimer <= 0) {
      const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (!f.attack) {
        if (moveX !== 0) {
          f.facing = moveX > 0 ? 1 : -1;
          const accel = f.grounded ? PHYSICS.groundAccel : PHYSICS.airAccel;
          f.vx += moveX * accel * dt;
          const cap = f.dashTimer > 0 ? Math.max(maxSpeed, PHYSICS.dashSpeed * 0.92) : maxSpeed;
          if (Math.abs(f.vx) > cap) {
            f.vx += (Math.sign(f.vx) * cap - f.vx) * Math.min(1, dt * 12);
          }
        } else {
          const friction = f.grounded ? PHYSICS.groundFriction : PHYSICS.airDrag;
          if (Math.abs(f.vx) <= friction * dt) f.vx = 0;
          else f.vx -= Math.sign(f.vx) * friction * dt;
        }
      } else {
        const drag = f.grounded ? 1800 : 400;
        if (Math.abs(f.vx) <= drag * dt) f.vx = 0;
        else f.vx -= Math.sign(f.vx) * drag * dt;
      }
    }

    if (f.grounded && input.down && f.onPlatformId && f.onPlatformId !== 'main' && !f.attack) {
      f.dropThroughTimer = 0.24;
      f.grounded = false;
      f.y += 4;
      f.vy = 110;
    }

    // Jump (can also jump-cancel a connected hit starter for true anime air combos!)
    const canJump = (!f.attack || f.attack.comboCancelReady) && f.hitstunTimer <= 0 && !f.wallSlipLocked;
    if (f.jumpBuffer > 0 && canJump) {
      if (f.coyoteTimer > 0) {
        f.vy = -PHYSICS.jumpSpeed;
        f.grounded = false;
        f.coyoteTimer = 0;
        f.jumpsUsed = 1;
        f.attack = null;
        f.scaleX = 0.82;
        f.scaleY = 1.22;
        f.jumpBuffer = 0;
        this.audio.playJump(false);
      } else if (f.wallDir !== 0 && !f.grounded) {
        f.vx = -f.wallDir * PHYSICS.wallJumpX;
        f.vy = -PHYSICS.wallJumpY;
        f.facing = f.wallDir === -1 ? 1 : -1;
        f.airOptionsLeft = PHYSICS.maxAirOptions;
        f.attack = null;
        f.scaleX = 0.84;
        f.scaleY = 1.2;
        f.jumpBuffer = 0;
        this.audio.playJump(true);
      } else if (f.airOptionsLeft > 0) {
        f.vy = -PHYSICS.airJumpSpeed;
        f.airOptionsLeft--;
        f.jumpsUsed++;
        f.attack = null;
        f.scaleX = 0.84;
        f.scaleY = 1.18;
        f.jumpBuffer = 0;
        this.audio.playJump(true);
        this.spawnRing(f.x, f.y, def.palette.aura, 20);
      }
    }

    if (!input.jumpHeld && f.vy < -280 && !f.attack && f.hitstunTimer <= 0 && f.dodgeTimer <= 0) {
      f.vy *= 0.84;
    }

    // Unique passive: Gojo (Limitless Flight) & Goku (Ki Flight) can hover & fly while holding Jump in air!
    const canFly = (def.passive === 'float' || def.passive === 'flight') && !f.grounded && f.hitstunTimer <= 0 && !f.attack && f.dodgeTimer <= 0;
    f.flying = canFly && input.jumpHeld;

    f.fastFalling = !f.grounded && !f.flying && input.down && f.vy > 40 && f.hitstunTimer <= 0 && !f.attack;

    const gcHover = f.attack && f.attack.isGravityCancel && f.attack.phase !== 'recovery';
    if (f.flying) {
      const targetVy = input.up ? -PHYSICS.flightLift : -18;
      f.vy += (targetVy - f.vy) * Math.min(1, dt * 8);
      if (Math.random() < 0.35) {
        this.spawnBurst(f.x, f.y - 10, def.palette.aura, 1, 'orb');
      }
    } else if (f.dodgeTimer <= 0 && !gcHover) {
      const grav = f.fastFalling ? PHYSICS.fastFallGravity : PHYSICS.gravity;
      f.vy += grav * dt;
      const capFall =
        f.wallDir !== 0 && f.vy > 0 && !f.wallSlipLocked && !input.down
          ? PHYSICS.wallSlideSpeed
          : f.fastFalling
          ? PHYSICS.maxFastFallSpeed
          : PHYSICS.maxFallSpeed;
      if (f.vy > capFall && f.hitstunTimer <= 0 && !(f.attack && f.attack.spec.isGroundPound)) {
        f.vy = capFall;
      }
    } else if (gcHover) {
      f.vy *= 0.72;
    }

    const prevY = f.y;
    const prevWall = f.wallDir;
    const wasGrounded = f.grounded;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.grounded = false;
    f.onPlatformId = null;
    f.wallDir = 0;

    for (const plat of this.stage.platforms) {
      const r = getPlatformRectAtTime(plat, this.time);
      const halfW = f.w * 0.44;
      const withinX = f.x + halfW > r.x && f.x - halfW < r.x + r.w;

      if (withinX && f.vy >= 0 && prevY <= r.y + 12 && f.y >= r.y) {
        if (!plat.solid && f.dropThroughTimer > 0) continue;
        f.y = r.y;
        f.vy = 0;
        f.grounded = true;
        f.onPlatformId = plat.id;
        f.airOptionsLeft = PHYSICS.maxAirOptions;
        f.jumpsUsed = 0;
        f.wallTouches = 0;
        f.wallSlipWarning = 0;
        f.wallSlipLocked = false;
        if (!wasGrounded) {
          f.scaleX = 1.22;
          f.scaleY = 0.78;
          this.audio.playLand();
          if (f.attack && f.attack.spec.isGroundPound) {
            this.spawnRing(f.x, f.y, def.palette.accent, 52);
            this.spawnBurst(f.x, f.y, def.palette.accent, 14, 'spark');
            this.spawnBurst(f.x, f.y - 4, '#64748b', 9, 'debris');
            this.camera.trauma = Math.min(1, this.camera.trauma + 0.35);
            f.attack = null;
          }
        }
      }

      if (plat.solid) {
        const feetBelowTop = f.y > r.y + 12;
        const headAboveBot = f.y - f.h < r.y + r.h;
        if (feetBelowTop && headAboveBot) {
          if (f.x + halfW > r.x && f.x < r.x + 28) {
            f.x = r.x - halfW;
            if (f.vx > 0) f.vx = 0;
            f.wallDir = 1;
          } else if (f.x - halfW < r.x + r.w && f.x > r.x + r.w - 28) {
            f.x = r.x + r.w + halfW;
            if (f.vx < 0) f.vx = 0;
            f.wallDir = -1;
          }
        }
      }
    }

    if (f.wallDir !== 0 && prevWall === 0 && !f.grounded) {
      f.wallTouches++;
      f.airOptionsLeft = PHYSICS.maxAirOptions;
      const slip = stepWallSlip(f.wallTouches);
      f.wallSlipWarning = slip.warning;
      f.wallSlipLocked = slip.locked;
      if (f.wallSlipLocked) {
        this.addCallout('WALL SLIP!', f.x, f.y - 78, '#ef3f3f', 0.85);
      }
    }

    f.scaleX += (1 - f.scaleX) * Math.min(1, dt * 14);
    f.scaleY += (1 - f.scaleY) * Math.min(1, dt * 14);

    if (f.grounded && Math.abs(f.vx) > 25) {
      f.runCycle += Math.abs(f.vx) * dt * 0.045;
    }

    this.updateScarf(f, dt);

    for (let i = f.afterimages.length - 1; i >= 0; i--) {
      f.afterimages[i].alpha -= dt * 4.5;
      if (f.afterimages[i].alpha <= 0) f.afterimages.splice(i, 1);
    }
  }

  private updateScarf(f: FighterState, dt: number): void {
    if (f.scarf.length === 0) return;
    f.scarf[0].x = f.x - f.facing * 6;
    f.scarf[0].y = f.y - 44;
    const windX = -f.facing * 120 - f.vx * 0.35 + Math.sin(this.time * 7 + f.slot) * 40;
    for (let i = 1; i < f.scarf.length; i++) {
      const node = f.scarf[i];
      const prev = f.scarf[i - 1];
      node.x += windX * dt * 0.45;
      node.y += (85 - f.vy * 0.25 + Math.cos(this.time * 6 + i) * 30) * dt * 0.45;
      const dx = node.x - prev.x;
      const dy = node.y - prev.y;
      const d = Math.hypot(dx, dy) || 1;
      node.x = prev.x + (dx / d) * 9;
      node.y = prev.y + (dy / d) * 9;
    }
  }

  private startAttack(
    f: FighterState,
    input: InputState,
    isHeavy: boolean,
    isGravityCancel: boolean,
    isComboCancel = false
  ): void {
    const def = CHARACTER_FORMS[f.formId];
    const dex = getDexSpeedScale(def);
    const holdingSide = input.left || input.right;
    const moveId = resolveMoveId({
      grounded: f.grounded,
      isGravityCancel,
      isHeavy,
      holdingSide,
      holdingDown: input.down,
      holdingUp: input.up,
    });

    const rawSpec = getMoveDefinition(def, moveId);
    const energyCost = rawSpec.energyCost ?? 0;
    if (energyCost > 0) {
      if (f.energy < energyCost) {
        if (!f.isAI && this.screen === 'playing') {
          this.addCallout(`NEED ${energyCost} EN`, f.x, f.y - 84, '#38bdf8', 0.85);
        }
        return;
      }
      f.energy = Math.max(0, f.energy - energyCost);
    }
    const isTransformed = f.transformTimer > 0;
    const hitBoost = isTransformed ? 1.15 : 1.0;
    const windupMult = (isComboCancel ? 0.58 : 0.94) * (isTransformed ? 0.84 : 1.0);
    const spec = {
      ...rawSpec,
      // Generous hitboxes & smoother active windows for an approachable, combo-friendly skill cap
      hitRadiusX: rawSpec.hitRadiusX * 1.22 * hitBoost,
      hitRadiusY: rawSpec.hitRadiusY * 1.22 * hitBoost,
      windup: (rawSpec.windup / dex) * windupMult,
      active: rawSpec.active * 1.24,
      recovery: (rawSpec.recovery / dex) * (isTransformed ? 0.88 : 0.96),
      selfVelX: rawSpec.selfVelX !== undefined ? rawSpec.selfVelX * (isTransformed ? 0.95 : 0.84) : undefined,
      selfVelY: rawSpec.selfVelY !== undefined ? rawSpec.selfVelY * 0.88 : undefined,
      projectileSpeed: rawSpec.projectileSpeed !== undefined ? rawSpec.projectileSpeed * (isTransformed ? 0.9 : 0.74) : undefined,
      accentColor: isTransformed
        ? (f.transformKind === 'baryon' ? '#f97316' : '#ec4899')
        : rawSpec.accentColor,
      secondaryColor: isTransformed
        ? (f.transformKind === 'baryon' ? '#fde047' : '#be123c')
        : rawSpec.secondaryColor,
    };

    const isExhaustedRecovery = moveId === 'recovery' && f.airOptionsLeft <= 0;
    if (moveId === 'recovery' && f.airOptionsLeft > 0) {
      f.airOptionsLeft--;
    }

    const sigName =
      moveId === 'nsig' || moveId === 'ssig' || moveId === 'dsig' || moveId === 'asig'
        ? (isTransformed && def.ultimate.transformedSkills
            ? def.ultimate.transformedSkills[moveId]
            : def.signatures[moveId].name)
        : undefined;

    const atk: ActiveAttack = {
      moveId,
      formId: f.formId,
      spec,
      timer: 0,
      phase: 'windup',
      hasHitIds: new Set<number>(),
      hitConnected: false,
      isGravityCancel,
      isExhaustedRecovery,
      facing: f.facing,
      accentColor: spec.accentColor,
      secondaryColor: spec.secondaryColor,
      sigName,
      comboCancelReady: false,
      firedProjectile: false,
      multiHitsDone: 0,
      didTeleport: false,
      sigEffect: spec.sigEffect ?? 'normal',
    };
    f.attack = atk;

    if (isGravityCancel) {
      this.spawnRing(f.x, f.y - 32, '#e0f2fe', 30);
      this.addCallout('GC!', f.x, f.y - 82, '#e0f2fe', 0.85);
    }

    if (isComboCancel) {
      this.spawnRing(f.x, f.y - 32, '#fde047', 26);
    }

    if (spec.isHeavy && !spec.isRecovery && !spec.isGroundPound) {
      this.audio.playSigCharge();
      if (sigName && this.screen === 'playing') {
        this.addCallout(sigName, f.x, f.y - 88, spec.accentColor, 0.85);
      }
    } else {
      this.audio.playSwing(spec.isHeavy, def.id === 'zoro' || def.id === 'tanjiro');
    }
  }

  private updateActiveAttack(f: FighterState, dt: number): void {
    const atk = f.attack;
    if (!atk) return;
    atk.timer += dt;
    const { spec } = atk;
    const prevPhase = atk.phase;

    if (atk.timer < spec.windup) {
      atk.phase = 'windup';
    } else if (atk.timer < spec.windup + spec.active) {
      atk.phase = 'active';
      const activeElapsed = atk.timer - spec.windup;

      // Multi-hit signature support (Cleave, Clone Barrage, Gatling, Asura, UI Flurry, Water Wheel, Frenzy Kicks!)
      const maxMulti = spec.multiHitCount ?? 1;
      if (maxMulti > 1) {
        const expectedHitSlot = Math.min(maxMulti, Math.floor((activeElapsed / Math.max(0.05, spec.active)) * maxMulti) + 1);
        if (expectedHitSlot > atk.multiHitsDone) {
          atk.multiHitsDone = expectedHitSlot;
          atk.hasHitIds.clear();
        }
      }

      if (prevPhase !== 'active') {
        // Teleport signature support (Gojo Limitless Warp, Sasuke Amenotejikara/Kirin, Goku Instant Transmission!)
        if (atk.sigEffect === 'teleport' && !atk.didTeleport) {
          atk.didTeleport = true;
          const opp = this.fighters[1 - f.slot];
          if (opp.respawnTimer <= 0) {
            this.spawnRing(f.x, f.y - 30, atk.accentColor, 34);
            f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, alpha: 0.9, color: atk.accentColor });
            const destX = Math.max(365, Math.min(915, opp.x - atk.facing * 56));
            f.x = destX;
            f.y = Math.max(120, opp.y - (atk.moveId === 'nsig' ? 8 : 18));
            f.facing = opp.x >= f.x ? 1 : -1;
            atk.facing = f.facing;
            this.spawnRing(f.x, f.y - 30, atk.secondaryColor ?? '#ffffff', 38);
          }
        }

        if (spec.selfVelX) f.vx = spec.selfVelX * atk.facing;
        if (spec.selfVelY !== undefined) {
          f.vy = atk.isExhaustedRecovery ? spec.selfVelY * 0.62 : spec.selfVelY;
        }
        if (spec.projectileSpeed && !atk.firedProjectile) {
          atk.firedProjectile = true;
          this.projectiles.push({
            id: this.nextEntityId++,
            ownerSlot: f.slot,
            x: f.x + atk.facing * 32,
            y: f.y - 30,
            vx: spec.projectileSpeed * atk.facing,
            vy: 0,
            radius: spec.projectileRadius ?? 20,
            damage: spec.damage * 0.72,
            baseKnockback: spec.baseKnockback * 0.88,
            knockbackGrowth: spec.knockbackGrowth * 0.9,
            angleDeg: spec.angleDeg,
            life: 0.9,
            color: spec.accentColor,
            secondaryColor: spec.secondaryColor ?? '#ffffff',
            kind: spec.projectileKind ?? 'orb',
            rot: 0,
          });
        }
        if (spec.isHeavy) {
          this.spawnBurst(f.x, f.y - 28, atk.accentColor, 9, 'spark');
          f.afterimages.push({
            x: f.x,
            y: f.y,
            facing: f.facing,
            alpha: 0.85,
            color: atk.accentColor,
          });
        }
      } else if (spec.isGroundPound) {
        f.vy = spec.selfVelY ?? 760;
      }
    } else if (atk.timer < spec.windup + spec.active + spec.recovery) {
      atk.phase = 'recovery';
    } else {
      f.attack = null;
    }
  }

  private resolveAttackCollisions(): void {
    for (let i = 0; i < 2; i++) {
      const attacker = this.fighters[i];
      const defender = this.fighters[1 - i];
      if (!attacker.attack || attacker.attack.phase !== 'active') continue;
      if (defender.respawnTimer > 0 || defender.invulnTimer > 0) continue;
      if (attacker.attack.hasHitIds.has(defender.slot)) continue;

      const hitbox = getAttackHitbox(attacker);
      if (!hitbox) continue;
      const hurtbox = getFighterHurtbox(defender);
      if (rectsOverlap(hitbox, hurtbox)) {
        attacker.attack.hasHitIds.add(defender.slot);
        attacker.attack.hitConnected = true;
        if (
          attacker.attack.spec.isStarter ||
          !attacker.attack.spec.isHeavy ||
          (attacker.attack.moveId !== 'gp' && attacker.attack.moveId !== 'recovery' && defender.damage < 140)
        ) {
          attacker.attack.comboCancelReady = true;
        }
        this.applyHit(attacker, defender, attacker.attack);
      }
    }
  }

  private applyHit(attacker: FighterState, defender: FighterState, atk: ActiveAttack): void {
    const atkDef = CHARACTER_FORMS[attacker.formId];
    const defDef = CHARACTER_FORMS[defender.formId];

    // Update live combo counter!
    attacker.comboCount++;
    attacker.comboTimer = PHYSICS.comboWindow;
    if (attacker.comboCount > attacker.maxCombo) {
      attacker.maxCombo = attacker.comboCount;
    }
    const comboMult = getComboDamageMultiplier(attacker.comboCount);
    const passiveDmgMult = getPassiveDamageMultiplier(atkDef.passive, attacker.damage);
    const multiCount = Math.max(1, atk.spec.multiHitCount ?? 1);
    const perHitScale = multiCount > 1 ? 1 / (multiCount * 0.72) : 1;

    const transformMult = attacker.transformTimer > 0 ? TRANSFORM_DAMAGE_MULT : 1.0;
    const dmgDealt =
      atk.spec.damage *
      GLOBAL_DAMAGE_SCALE *
      transformMult *
      perHitScale *
      getAttackMultiplier(atkDef) *
      getDefenseMultiplier(defDef) *
      comboMult *
      passiveDmgMult;
    defender.damage = Math.min(999, defender.damage + dmgDealt);
    attacker.damageDealt += dmgDealt;
    attacker.hitsLanded++;

    const isSig =
      atk.moveId === 'nsig' ||
      atk.moveId === 'ssig' ||
      atk.moveId === 'dsig' ||
      atk.moveId === 'asig';
    if (isSig) {
      attacker.sigHitsLanded++;
      // Sukuna passive: Shrine Dominance heals 2% self-damage on sig hit!
      if (atkDef.passive === 'lifesteal' && attacker.damage > 0) {
        attacker.damage = Math.max(0, attacker.damage - 2);
      }
    }

    // Charge Ultimate meter generously on hit and taking damage!
    const ultAtkMult = atkDef.passive === 'cloneSpeed' ? 1.25 : 1.0;
    if (attacker.transformTimer <= 0) {
      attacker.ultimateMeter = gainUltimateMeter(attacker.ultimateMeter, (isSig ? 11 : 7) * ultAtkMult);
    }
    if (defender.transformTimer <= 0) {
      defender.ultimateMeter = gainUltimateMeter(defender.ultimateMeter, dmgDealt * 0.58);
    }
    attacker.energy = Math.min(
      PHYSICS.energyMax,
      attacker.energy + (isSig ? PHYSICS.energyOnHitSig : PHYSICS.energyOnHitLight)
    );

    const kb = calculateKnockback({
      targetDamage: defender.damage,
      baseKnockback: atk.spec.baseKnockback,
      knockbackGrowth: atk.spec.knockbackGrowth,
      attackerDef: atkDef,
      defenderDef: defDef,
    });
    const passiveKbScale = getPassiveKnockbackScale(defDef.passive, defender.damage);
    const isFinalMulti = atk.multiHitsDone >= multiCount;

    // Distinct behavior for Pull vs Multi-Hit vs Standard launches!
    if (atk.sigEffect === 'pull' && !isFinalMulti) {
      const pullX = attacker.x + atk.facing * atk.spec.hitOffsetX * 0.65;
      const pullY = attacker.y + atk.spec.hitOffsetY;
      defender.vx = (pullX - defender.x) * 4.5;
      defender.vy = (pullY - (defender.y - 30)) * 4.0 - 95;
      defender.grounded = false;
      defender.hitstunTimer = 0.42;
      defender.hitFlashTimer = 0.08;
    } else if (multiCount > 1 && !isFinalMulti) {
      defender.vx = atk.facing * 55;
      defender.vy = -85;
      defender.grounded = false;
      defender.hitstunTimer = 0.36;
      defender.hitFlashTimer = 0.07;
    } else if (!defender.armorActive) {
      const comboKbScale = atk.spec.isStarter && attacker.comboCount < 5 ? 0.72 : defender.damage < 60 ? 0.88 : 1.0;
      const vel = calculateLaunchVelocity(kb * comboKbScale * passiveKbScale, atk.spec.angleDeg, atk.facing);
      defender.vx = vel.vx;
      defender.vy = vel.vy;
      defender.grounded = false;
      defender.attack = null;
      defender.dodgeTimer = 0;
      defender.hitstunTimer = calculateHitstun(atk.spec.hitstunBase, kb);
      defender.hitFlashTimer = atk.spec.isHeavy ? 0.12 : 0.08;
      defender.airOptionsLeft = PHYSICS.maxAirOptions;
      defender.scaleX = 1.28;
      defender.scaleY = 0.78;
    } else {
      // Super-armor trade!
      defender.hitFlashTimer = 0.06;
      this.addCallout('ARMOR', defender.x, defender.y - 78, '#fde047', 0.72);
    }

    // Grant Brawlhalla Chase Dodge to attacker!
    attacker.chaseDodgesLeft = attacker.grounded ? 2 : 1;
    attacker.chaseDodgeWindow = PHYSICS.chaseDodgeWindow;

    const heavy = (atk.spec.isHeavy && isFinalMulti) || kb > 600;
    this.hitstopTimer = Math.max(this.hitstopTimer, heavy ? 0.056 : 0.022);
    this.camera.trauma = Math.min(1, this.camera.trauma + (heavy ? 0.44 : 0.14));

    const hitX = (attacker.x + defender.x) * 0.5;
    const hitY = (attacker.y + defender.y) * 0.5 - 30;
    const tierCol = getDamageTierColor(getDamageTier(defender.damage));
    this.spawnBurst(hitX, hitY, tierCol, heavy ? 20 : 10, 'spark');
    this.spawnBurst(hitX, hitY, atk.accentColor, heavy ? 10 : 5, 'ember');
    if (heavy) {
      this.spawnBurst(hitX, hitY, atk.secondaryColor || '#ffffff', 6, 'slash');
      this.spawnBurst(hitX, hitY, '#94a3b8', 6, 'debris');
    }
    this.spawnRing(hitX, hitY, atk.accentColor, heavy ? 62 : 30);

    if (attacker.comboCount >= 2 && this.screen === 'playing') {
      this.addCallout(
        `${attacker.comboCount} HIT!`,
        hitX,
        hitY - 46,
        attacker.comboCount >= 4 ? '#fde047' : atk.accentColor,
        Math.min(1.45, 0.95 + attacker.comboCount * 0.08)
      );
    }

    this.audio.playHit(heavy, defender.damage, attacker.comboCount);
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += dt * 16;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const target = this.fighters[1 - p.ownerSlot];
      if (target.respawnTimer <= 0 && target.invulnTimer <= 0) {
        if (Math.hypot(p.x - target.x, p.y - (target.y - 32)) < p.radius + 24) {
          const attacker = this.fighters[p.ownerSlot];
          attacker.comboCount++;
          attacker.comboTimer = PHYSICS.comboWindow;
          if (attacker.comboCount > attacker.maxCombo) attacker.maxCombo = attacker.comboCount;

          const projDmg =
            p.damage *
            GLOBAL_DAMAGE_SCALE *
            (attacker.transformTimer > 0 ? TRANSFORM_DAMAGE_MULT : 1.0) *
            getComboDamageMultiplier(attacker.comboCount);
          const kb = calculateKnockback({
            targetDamage: target.damage + projDmg,
            baseKnockback: p.baseKnockback,
            knockbackGrowth: p.knockbackGrowth,
            attackerDef: CHARACTER_FORMS[attacker.formId],
            defenderDef: CHARACTER_FORMS[target.formId],
          });
          const vel = calculateLaunchVelocity(kb, p.angleDeg, p.vx >= 0 ? 1 : -1);
          target.damage += projDmg;
          attacker.damageDealt += projDmg;
          attacker.sigHitsLanded++;
          if (attacker.transformTimer <= 0) {
            attacker.ultimateMeter = gainUltimateMeter(attacker.ultimateMeter, 10);
          }
          if (target.transformTimer <= 0) {
            target.ultimateMeter = gainUltimateMeter(target.ultimateMeter, projDmg * 0.52);
          }
          target.vx = vel.vx;
          target.vy = vel.vy;
          target.hitstunTimer = calculateHitstun(0.36, kb);
          target.hitFlashTimer = 0.1;
          this.spawnBurst(p.x, p.y, p.color, 14, 'spark');
          this.spawnRing(p.x, p.y, p.secondaryColor, 40);
          this.audio.playHit(true, target.damage, attacker.comboCount);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private checkBlastZones(): void {
    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i];
      if (f.respawnTimer > 0) continue;
      const side = checkBlastZone(f.x, f.y, this.stage);
      if (!side) continue;

      const opp = this.fighters[1 - i];
      const def = CHARACTER_FORMS[f.formId];
      const koX = Math.max(40, Math.min(WORLD_WIDTH - 40, f.x));
      const koY = Math.max(40, Math.min(WORLD_HEIGHT - 40, f.y));
      const dirX = side === 'left' ? -1 : side === 'right' ? 1 : 0;
      const dirY = side === 'top' ? -1 : side === 'bottom' ? 1 : 0;

      this.koEffects.push({
        x: koX,
        y: koY,
        dirX,
        dirY,
        color: def.palette.accent,
        timer: 0.72,
        maxTimer: 0.72,
      });
      this.spawnBurst(koX, koY, def.palette.accent, 28, 'spark');
      this.camera.trauma = 0.85;
      this.hitstopTimer = 0.075;
      this.audio.playKo();

      if (this.screen === 'title' || this.config.mode === 'training') {
        f.respawnTimer = 0.75;
        continue;
      }

      f.stocks = Math.max(0, f.stocks - 1);
      opp.kosScored++;
      this.addCallout('K.O.!', koX, Math.max(120, Math.min(560, koY)), '#fde047', 1.4);

      if (f.stocks > 0) {
        f.respawnTimer = PHYSICS.respawnDelay;
      } else {
        f.respawnTimer = 999;
        this.winnerSlot = evaluateWinner(
          [this.fighters[0].stocks, this.fighters[1].stocks],
          [this.fighters[0].damage, this.fighters[1].damage],
          false
        );
        this.endBeatTimer = 0.65;
      }
      this.emitHud();
    }
  }

  private updateCamera(dt: number): void {
    const f0 = this.fighters[0];
    const f1 = this.fighters[1];
    const active: FighterState[] = [];
    if (f0.respawnTimer < 10) active.push(f0);
    if (f1.respawnTimer < 10) active.push(f1);

    let targetX = WORLD_WIDTH * 0.5;
    let targetY = 400;
    let targetZoom = 1.05;

    if (this.screen === 'title') {
      targetX = 435;
      targetY = 395;
      targetZoom = 0.86;
    } else if (active.length === 2) {
      targetX = (active[0].x + active[1].x) * 0.5;
      targetY = Math.min(460, Math.max(250, (active[0].y + active[1].y) * 0.5 - 45));
      const dist = Math.hypot(active[0].x - active[1].x, active[0].y - active[1].y);
      targetZoom = Math.max(0.76, Math.min(1.18, 1.32 - dist / 1450));
    }

    if (this.screen !== 'title') {
      targetX = Math.max(460, Math.min(820, targetX));
    }
    this.camera.x += (targetX - this.camera.x) * Math.min(1, dt * 5.2);
    this.camera.y += (targetY - this.camera.y) * Math.min(1, dt * 4.5);
    this.camera.zoom += (targetZoom - this.camera.zoom) * Math.min(1, dt * 4.0);
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    kind: Particle['kind']
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const ang = Math.random() * Math.PI * 2;
      const spd =
        kind === 'ember' || kind === 'orb'
          ? 35 + Math.random() * 150
          : kind === 'debris'
          ? 140 + Math.random() * 290
          : 150 + Math.random() * 410;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy =
        kind === 'ember'
          ? -90 - Math.random() * 140
          : kind === 'debris'
          ? -180 - Math.random() * 200
          : Math.sin(ang) * spd;
      p.size =
        kind === 'debris'
          ? 4 + Math.random() * 4.5
          : kind === 'slash'
          ? 10 + Math.random() * 10
          : 3.5 + Math.random() * 5.2;
      p.color = kind === 'debris' ? color : i % 3 === 0 ? '#ffffff' : color;
      p.alpha = 1;
      p.maxLife =
        kind === 'ember' || kind === 'orb'
          ? 0.48 + Math.random() * 0.34
          : kind === 'debris'
          ? 0.52 + Math.random() * 0.28
          : 0.24 + Math.random() * 0.26;
      p.life = p.maxLife;
      p.gravity =
        kind === 'ember'
          ? -130
          : kind === 'orb'
          ? -55
          : kind === 'debris'
          ? 760
          : kind === 'circle'
          ? 240
          : 110;
      p.kind = kind;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * (kind === 'debris' ? 14 : 6);
    }
  }

  private spawnRing(x: number, y: number, color: string, size: number): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.size = size;
    p.color = color;
    p.alpha = 0.95;
    p.maxLife = 0.3;
    p.life = p.maxLife;
    p.gravity = 0;
    p.kind = 'ring';
    p.rot = 0;
    p.vrot = 0;
  }

  private addCallout(text: string, x: number, y: number, color: string, scale = 1): void {
    this.callouts.push({ text, x, y, vy: -48, color, life: 0.72, maxLife: 0.72, scale });
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 'ember' || p.kind === 'orb') {
        const drag = Math.max(0, 1 - dt * 2.4);
        p.vx *= drag;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
  }

  private updateKoEffects(dt: number): void {
    for (let i = this.koEffects.length - 1; i >= 0; i--) {
      this.koEffects[i].timer -= dt;
      if (this.koEffects[i].timer <= 0) this.koEffects.splice(i, 1);
    }
  }

  private updateCallouts(dt: number): void {
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y += c.vy * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  private updateAmbientPetals(dt: number): void {
    for (const p of this.petals) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.x < -30) p.x = WORLD_WIDTH + 20;
      if (p.y > WORLD_HEIGHT + 30) {
        p.y = -20;
        p.x = Math.random() * WORLD_WIDTH;
      }
    }
  }

  private render(): void {
    this.renderer.render(this.ctx, this.viewportW, this.viewportH, {
      stage: this.stage,
      fighters: this.fighters,
      projectiles: this.projectiles,
      particles: this.particles,
      petals: this.petals,
      koEffects: this.koEffects,
      callouts: this.callouts,
      camera: this.camera,
      time: this.time,
      activeUltimate: this.activeUltimate,
      showIndicators: this.screen === 'playing' || this.screen === 'paused',
      dimForOverlay: this.screen === 'title' || this.screen === 'select',
    });
  }

  private emitHud(): void {
    const buildFighterSnap = (f: FighterState) => {
      const duo = ANIME_DUOS[f.animeId];
      const def = CHARACTER_FORMS[f.formId];
      const partnerId = duo.forms[f.formIndex === 0 ? 1 : 0];
      const partnerDef = CHARACTER_FORMS[partnerId];
      const maxCd = f.grounded ? PHYSICS.dodgeCooldownGround : PHYSICS.dodgeCooldownAir;
      return {
        slot: f.slot,
        animeId: f.animeId,
        animeTitle: duo.animeTitle,
        formId: f.formId,
        formIndex: f.formIndex,
        name: def.name,
        partnerName: partnerDef.name,
        duoPortraitUrl: duo.duoPortraitUrl,
        portraitSide: def.side,
        isAI: f.isAI,
        damage: Math.round(f.damage),
        damageTier: getDamageTier(f.damage),
        stocks: f.stocks,
        maxStocks: f.maxStocks,
        dodgeReadyPct: f.dodgeCooldown <= 0 ? 1 : Math.max(0, 1 - f.dodgeCooldown / maxCd),
        swapReadyPct: f.swapCooldown <= 0 ? 1 : Math.max(0, 1 - f.swapCooldown / PHYSICS.swapCooldown),
        ultimatePct: Math.min(1, f.ultimateMeter / PHYSICS.ultimateMax),
        energy: Math.round(f.energy),
        energyPct: Math.min(1, f.energy / PHYSICS.energyMax),
        ultimateName: def.ultimate.name,
        ultimateType: def.ultimate.type,
        transformPct: f.transformMaxTimer > 0 ? Math.max(0, f.transformTimer / f.transformMaxTimer) : 0,
        transformLabel:
          f.transformKind === 'baryon'
            ? 'BARYON MODE'
            : f.transformKind === 'awakened_demon'
            ? 'AWAKENED DEMON'
            : null,
        passiveName: def.passiveName,
        comboRoute: def.comboRoute,
        airOptionsLeft: f.airOptionsLeft,
        wallSlipLocked: f.wallSlipLocked,
        comboCount: f.comboCount,
        maxCombo: f.maxCombo,
        damageDealt: Math.round(f.damageDealt),
        kosScored: f.kosScored,
        sigHitsLanded: f.sigHitsLanded,
        swapsPerformed: f.swapsPerformed,
        accentColor: f.transformKind === 'baryon' ? '#f97316' : f.transformKind === 'awakened_demon' ? '#ec4899' : def.palette.accent,
        skills:
          f.transformTimer > 0 && def.ultimate.transformedSkills
            ? def.ultimate.transformedSkills
            : {
                nsig: def.signatures.nsig.name,
                ssig: def.signatures.ssig.name,
                dsig: def.signatures.dsig.name,
                asig: def.signatures.asig.name,
              },
        skillEnergyCosts: {
          nsig: def.signatures.nsig.energyCost ?? 0,
          ssig: def.signatures.ssig.energyCost ?? 0,
          dsig: def.signatures.dsig.energyCost ?? 0,
          asig: def.signatures.asig.energyCost ?? 0,
        },
      };
    };

    this.callbacks.onHudUpdate({
      screen: this.screen,
      mode: this.config.mode,
      stageName: this.stage.name,
      timeRemaining: Math.ceil(this.timeRemaining),
      matchElapsed: Math.floor(this.matchElapsed),
      countdown: Math.ceil(this.countdown),
      fighters: [buildFighterSnap(this.fighters[0]), buildFighterSnap(this.fighters[1])],
      winnerSlot: this.winnerSlot,
      muted: this.audio.muted,
    });
  }
}

export type { GameMode };
