import type {
  ActiveUltimate,
  Callout,
  CharacterFormDefinition,
  FighterState,
  KoEffect,
  Projectile,
  StageDefinition,
} from './types';
import { WORLD_HEIGHT, WORLD_WIDTH } from './types';
import { ANIME_DUOS, CHARACTER_FORMS, STAGE_BG_TORII } from './roster';
import { getPlatformRectAtTime } from './rules';
import { drawArticulatedFighter } from './characterRig';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'circle' | 'spark' | 'ring' | 'petal' | 'ember' | 'slash' | 'debris' | 'orb';
  rot: number;
  vrot: number;
}

export interface AmbientPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  trauma: number;
}

export interface RenderState {
  stage: StageDefinition;
  fighters: [FighterState, FighterState];
  projectiles: Projectile[];
  particles: Particle[];
  petals: AmbientPetal[];
  koEffects: KoEffect[];
  callouts: Callout[];
  camera: CameraState;
  time: number;
  activeUltimate: ActiveUltimate | null;
  showIndicators: boolean;
  dimForOverlay: boolean;
}

export class GameRenderer {
  private bgImage: HTMLImageElement | null = null;
  private bgLoaded = false;
  private bgCacheCanvas: HTMLCanvasElement | null = null;
  private bgCacheKey = '';
  private duoImages: Map<string, HTMLImageElement> = new Map();

  constructor() {
    if (typeof Image !== 'undefined') {
      const img = new Image();
      img.onload = () => {
        this.bgLoaded = true;
        this.bgCacheKey = '';
      };
      img.src = STAGE_BG_TORII;
      this.bgImage = img;

      Object.values(ANIME_DUOS).forEach((duo) => {
        const p = new Image();
        p.src = duo.duoPortraitUrl;
        this.duoImages.set(duo.id, p);
      });
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    state: RenderState
  ): void {
    ctx.save();
    ctx.clearRect(0, 0, viewportW, viewportH);

    // 1. Cached sky painting
    this.drawBackground(ctx, viewportW, viewportH, state);

    // 1b. Domain Expansion / Ultimate world backdrop takeover!
    if (state.activeUltimate && !state.activeUltimate.inCutIn) {
      this.drawUltimateBackdrop(ctx, viewportW, viewportH, state.activeUltimate, state.time);
    }

    // 2. Ambient petals/motes
    this.drawAmbientPetals(ctx, viewportW, viewportH, state);

    // 3. Apply world camera transform
    const baseScale = Math.max(viewportW / WORLD_WIDTH, viewportH / WORLD_HEIGHT) * 0.94;
    const scale = Math.min(viewportW / 900, viewportH / 520, baseScale * state.camera.zoom);
    const shakeMag = state.camera.trauma * state.camera.trauma * 16;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    ctx.save();
    ctx.translate(viewportW * 0.5 + shakeX, viewportH * 0.52 + shakeY);
    ctx.scale(scale, scale);
    ctx.translate(-state.camera.x, -state.camera.y);

    // 4. Stage platforms & props
    this.drawStage(ctx, state.stage, state.time);

    // 5. Signature Projectiles (Hollow Purple, Rasenshuriken, Furnace, Slash, Spirit Bomb...)
    for (const proj of state.projectiles) {
      this.drawProjectile(ctx, proj, state.time);
    }

    // 7. Afterimages & transformation trails
    for (const f of state.fighters) {
      this.drawAfterimages(ctx, f);
    }

    // 8. Fighters (draw active attacker on top for impact clarity)
    const order =
      state.fighters[0].attack && !state.fighters[1].attack
        ? [state.fighters[1], state.fighters[0]]
        : [state.fighters[0], state.fighters[1]];
    for (const f of order) {
      this.drawGroundShadow(ctx, f, state.stage, state.time);
    }
    for (const f of order) {
      this.drawFighter(ctx, f, state.time, state.showIndicators);
    }

    // 9. Pooled particles
    this.drawParticles(ctx, state.particles);

    // 10. KO blast pillars
    for (const ko of state.koEffects) {
      this.drawKoEffect(ctx, ko);
    }

    // 11. World callouts (Skill names, SWAP!, 5 HIT COMBO!, K.O.!)
    for (const c of state.callouts) {
      this.drawCallout(ctx, c);
    }

    ctx.restore();

    // 12. Off-screen portrait indicators
    if (state.showIndicators) {
      this.drawOffscreenIndicators(ctx, viewportW, viewportH, scale, shakeX, shakeY, state);
    }

    // Title directional scrim for crisp negative space
    if (state.dimForOverlay) {
      const grad = ctx.createLinearGradient(0, 0, viewportW * 0.48, 0);
      grad.addColorStop(0, 'rgba(13, 27, 46, 0.58)');
      grad.addColorStop(1, 'rgba(13, 27, 46, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewportW, viewportH);

      const botGrad = ctx.createLinearGradient(0, viewportH - 80, 0, viewportH);
      botGrad.addColorStop(0, 'rgba(13, 27, 46, 0)');
      botGrad.addColorStop(1, 'rgba(13, 27, 46, 0.5)');
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, viewportH - 80, viewportW, 80);
    }

    // 13. Cinematic Ultimate / Domain Expansion Foreground & Cut-In Banner!
    if (state.activeUltimate) {
      this.drawUltimateOverlay(ctx, viewportW, viewportH, scale, shakeX, shakeY, state);
    }

    ctx.restore();
  }

  private ensureBgCache(w: number, h: number, stage: StageDefinition): void {
    const key = `${w}x${h}:${stage.id}:${this.bgLoaded ? 1 : 0}`;
    if (this.bgCacheCanvas && this.bgCacheKey === key) return;
    if (typeof document === 'undefined') return;
    const c = this.bgCacheCanvas || document.createElement('canvas');
    c.width = w;
    c.height = h;
    const bctx = c.getContext('2d');
    if (!bctx) return;

    const skyGrad = bctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, stage.skyTop);
    skyGrad.addColorStop(1, stage.skyBottom);
    bctx.fillStyle = skyGrad;
    bctx.fillRect(0, 0, w, h);

    if (this.bgImage && this.bgLoaded) {
      const img = this.bgImage;
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      let drawW = w * 1.06;
      let drawH = drawW / imgAspect;
      if (drawH < h * 1.06) {
        drawH = h * 1.06;
        drawW = drawH * imgAspect;
      }
      bctx.drawImage(img, (w - drawW) * 0.5, (h - drawH) * 0.5, drawW, drawH);

      if (stage.id === 'shrine') {
        bctx.fillStyle = 'rgba(18, 52, 74, 0.34)';
        bctx.fillRect(0, 0, w, h);
      } else if (stage.id === 'rooftop') {
        bctx.fillStyle = 'rgba(215, 236, 255, 0.16)';
        bctx.fillRect(0, 0, w, h);
      }
    }

    this.bgCacheCanvas = c;
    this.bgCacheKey = key;
  }

  private drawBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RenderState
  ): void {
    const { stage, time } = state;
    this.ensureBgCache(w, h, stage);
    if (this.bgCacheCanvas) {
      ctx.drawImage(this.bgCacheCanvas, 0, 0);
    }

    if (stage.id === 'shrine' && Math.sin(time * 0.55) > 0.985) {
      ctx.fillStyle = 'rgba(255, 248, 200, 0.12)';
      ctx.fillRect(0, 0, w, h);
    }

    // Atmospheric diagonal sunbeams / god-rays for volumetric depth
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const rx = w * (0.18 + i * 0.28) + Math.sin(time * 0.35 + i) * 32;
      const rw = 90 + i * 28;
      const rayGrad = ctx.createLinearGradient(rx, 0, rx + 210, h);
      rayGrad.addColorStop(0, stage.id === 'shrine' ? 'rgba(125,211,252,0.09)' : 'rgba(255,244,204,0.09)');
      rayGrad.addColorStop(1, 'rgba(255,244,204,0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + rw, 0);
      ctx.lineTo(rx + rw + 280, h);
      ctx.lineTo(rx + 180, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.fillStyle =
      stage.id === 'shrine' ? 'rgba(210, 230, 242, 0.14)' : 'rgba(255, 247, 235, 0.2)';
    for (let i = 0; i < 3; i++) {
      const cx = ((i * 520 + time * (10 + i * 3)) % (w + 380)) - 190;
      const cy = h * (0.78 + (i % 2) * 0.08);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 185 + i * 22, 42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawAmbientPetals(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RenderState
  ): void {
    ctx.save();
    for (const p of state.petals) {
      const sx = p.x * (w / WORLD_WIDTH);
      const sy = p.y * (h / WORLD_HEIGHT);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawStage(ctx: CanvasRenderingContext2D, stage: StageDefinition, time: number): void {
    const mainRect = getPlatformRectAtTime(stage.platforms[0], time);
    if (stage.id === 'torii') {
      this.drawToriiGate(ctx, mainRect.x + mainRect.w * 0.5, mainRect.y);
    } else if (stage.id === 'shrine') {
      this.drawShrineLanterns(ctx, mainRect);
    } else if (stage.id === 'rooftop') {
      this.drawRooftopRailing(ctx, mainRect);
    }

    for (const plat of stage.platforms) {
      const r = getPlatformRectAtTime(plat, time);
      if (plat.solid) {
        this.drawSolidIsland(ctx, r.x, r.y, r.w, r.h, stage.id);
      } else {
        this.drawSoftPlatform(ctx, r.x, r.y, r.w, r.h, stage.accentColor, !!plat.moveAmpX);
      }
    }
  }

  private drawToriiGate(ctx: CanvasRenderingContext2D, cx: number, groundY: number): void {
    ctx.save();
    ctx.translate(cx, groundY);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#1b1d2b';
    ctx.lineWidth = 3;

    ctx.fillStyle = '#c43a2f';
    ctx.fillRect(-130, -210, 22, 210);
    ctx.strokeRect(-130, -210, 22, 210);
    ctx.fillRect(108, -210, 22, 210);
    ctx.strokeRect(108, -210, 22, 210);

    ctx.fillStyle = '#d14338';
    ctx.fillRect(-162, -162, 324, 16);
    ctx.strokeRect(-162, -162, 324, 16);

    ctx.fillStyle = '#b93126';
    ctx.beginPath();
    ctx.moveTo(-188, -216);
    ctx.quadraticCurveTo(0, -196, 188, -216);
    ctx.lineTo(182, -192);
    ctx.quadraticCurveTo(0, -176, -182, -192);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#242938';
    ctx.beginPath();
    ctx.moveTo(-194, -224);
    ctx.quadraticCurveTo(0, -203, 194, -224);
    ctx.lineTo(188, -214);
    ctx.quadraticCurveTo(0, -196, -188, -214);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1f2333';
    ctx.fillRect(-16, -198, 32, 36);
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 2;
    ctx.strokeRect(-13, -195, 26, 30);
    ctx.restore();
  }

  private drawShrineLanterns(ctx: CanvasRenderingContext2D, main: { x: number; y: number; w: number }): void {
    for (const lx of [main.x + 56, main.x + main.w - 56]) {
      ctx.save();
      ctx.translate(lx, main.y);
      ctx.strokeStyle = '#1a202c';
      ctx.lineWidth = 2.5;
      ctx.fillStyle = '#586978';
      ctx.fillRect(-14, -14, 28, 14);
      ctx.strokeRect(-14, -14, 28, 14);
      ctx.fillRect(-7, -56, 14, 42);
      ctx.strokeRect(-7, -56, 14, 42);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-10, -74, 20, 18);
      ctx.strokeRect(-10, -74, 20, 18);
      ctx.fillStyle = '#3b4a59';
      ctx.beginPath();
      ctx.moveTo(-22, -74);
      ctx.lineTo(0, -90);
      ctx.lineTo(22, -74);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawRooftopRailing(ctx: CanvasRenderingContext2D, main: { x: number; y: number; w: number }): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(30, 48, 72, 0.52)';
    ctx.lineWidth = 2.5;
    for (let x = main.x + 28; x <= main.x + main.w - 28; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, main.y);
      ctx.lineTo(x, main.y - 52);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(main.x + 20, main.y - 52);
    ctx.lineTo(main.x + main.w - 20, main.y - 52);
    ctx.moveTo(main.x + 20, main.y - 26);
    ctx.lineTo(main.x + main.w - 20, main.y - 26);
    ctx.stroke();
    ctx.restore();
  }

  private drawSolidIsland(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    stageId: StageDefinition['id']
  ): void {
    ctx.save();
    const ink = '#181d2b';
    const cliffMain = stageId === 'shrine' ? '#364b5d' : stageId === 'rooftop' ? '#465874' : '#574e63';
    const cliffShade = stageId === 'shrine' ? '#243442' : stageId === 'rooftop' ? '#2f3d54' : '#3a3245';
    const cliffWarm = stageId === 'shrine' ? '#4f6c82' : stageId === 'rooftop' ? '#607596' : '#7b6c7a';

    ctx.fillStyle = cliffMain;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y + 18);
    ctx.lineTo(x + w, y + 18);
    ctx.lineTo(x + w - 8, y + h - 8);
    ctx.lineTo(x + w * 0.88, y + h + 38);
    ctx.lineTo(x + w * 0.72, y + h + 64);
    ctx.lineTo(x + w * 0.56, y + h + 34);
    ctx.lineTo(x + w * 0.44, y + h + 78);
    ctx.lineTo(x + w * 0.28, y + h + 36);
    ctx.lineTo(x + w * 0.12, y + h + 50);
    ctx.lineTo(x + 10, y + h - 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cliffWarm;
    ctx.beginPath();
    ctx.moveTo(x, y + 18);
    ctx.lineTo(x + w * 0.42, y + 18);
    ctx.lineTo(x + w * 0.34, y + h + 24);
    ctx.lineTo(x + w * 0.12, y + h + 50);
    ctx.lineTo(x + 10, y + h - 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cliffShade;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.58, y + 18);
    ctx.lineTo(x + w, y + 18);
    ctx.lineTo(x + w - 8, y + h - 8);
    ctx.lineTo(x + w * 0.88, y + h + 38);
    ctx.lineTo(x + w * 0.72, y + h + 64);
    ctx.lineTo(x + w * 0.56, y + h + 34);
    ctx.closePath();
    ctx.fill();

    ctx.stroke();

    ctx.fillStyle = stageId === 'shrine' ? '#6cc7bf' : stageId === 'rooftop' ? '#a5c4e8' : '#f29f6d';
    ctx.fillRect(x + 3, y + 22, 6, h - 32);
    ctx.fillRect(x + w - 9, y + 22, 6, h - 32);

    const deckColor =
      stageId === 'shrine' ? '#4d8b7b' : stageId === 'rooftop' ? '#cbd5e1' : '#589652';
    const deckTrim =
      stageId === 'shrine' ? '#95d9cb' : stageId === 'rooftop' ? '#f8fafc' : '#96d97e';
    ctx.fillStyle = deckColor;
    ctx.fillRect(x - 8, y, w + 16, 22);
    ctx.fillStyle = deckTrim;
    ctx.fillRect(x - 8, y, w + 16, 7);

    if (stageId !== 'rooftop') {
      ctx.fillStyle = deckColor;
      for (let gx = x + 16; gx < x + w - 20; gx += 46) {
        ctx.beginPath();
        ctx.moveTo(gx, y + 21);
        ctx.lineTo(gx + 10, y + 31);
        ctx.lineTo(gx + 22, y + 21);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(x - 8, y, w + 16, 22);
    ctx.fillStyle = stageId === 'rooftop' ? '#e14a3e' : '#ffd452';
    ctx.fillRect(x + w * 0.5 - 38, y + 2, 76, 4);
    ctx.restore();
  }

  private drawSoftPlatform(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    accent: string,
    isMoving: boolean
  ): void {
    ctx.save();
    ctx.fillStyle = '#384359';
    ctx.strokeStyle = '#181d2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isMoving ? '#62d1c8' : '#e8edf5';
    ctx.fillRect(x + 3, y + 2, w - 6, 5);
    ctx.fillStyle = accent;
    ctx.fillRect(x + 8, y + h - 6, 18, 4);
    ctx.fillRect(x + w - 26, y + h - 6, 18, 4);
    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: Projectile, time: number): void {
    ctx.save();
    ctx.translate(proj.x, proj.y);

    if (proj.kind === 'orb') {
      const pulse = 1 + Math.sin(time * 28) * 0.1;
      const r = proj.radius * pulse;
      ctx.fillStyle = proj.color;
      ctx.strokeStyle = '#161b2a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = proj.secondaryColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, time * 12, time * 12 + Math.PI * 1.3);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === 'shuriken') {
      ctx.rotate(proj.rot);
      ctx.fillStyle = proj.color;
      ctx.strokeStyle = '#161b2a';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(proj.radius * 1.2, 0);
        ctx.lineTo(0, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === 'slash') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.rotate(ang);
      ctx.strokeStyle = proj.color;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-8, 0, proj.radius * 1.15, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    } else {
      // Fireball / Furnace arrow / energy blast
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.rotate(ang);
      ctx.fillStyle = proj.color;
      ctx.strokeStyle = '#161b2a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(proj.radius * 1.35, 0);
      ctx.lineTo(-proj.radius, -proj.radius * 0.65);
      ctx.lineTo(-proj.radius * 0.5, 0);
      ctx.lineTo(-proj.radius, proj.radius * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = proj.secondaryColor;
      ctx.beginPath();
      ctx.ellipse(2, 0, proj.radius * 0.65, proj.radius * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, f: FighterState): void {
    if (f.afterimages.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const img of f.afterimages) {
      ctx.globalAlpha = img.alpha * 0.38;
      ctx.fillStyle = img.color;
      ctx.beginPath();
      ctx.ellipse(img.x, img.y - 34, 15, 26, img.facing * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(img.x + img.facing * 4, img.y - 62, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Projects a soft dynamic ground shadow onto the nearest platform directly beneath a fighter. */
  private drawGroundShadow(
    ctx: CanvasRenderingContext2D,
    f: FighterState,
    stage: StageDefinition,
    time: number
  ): void {
    if (f.respawnTimer > 0) return;
    let bestY = Infinity;
    for (const plat of stage.platforms) {
      const r = getPlatformRectAtTime(plat, time);
      if (f.x >= r.x + 6 && f.x <= r.x + r.w - 6 && r.y >= f.y - 6 && r.y < bestY) {
        bestY = r.y;
      }
    }
    if (!Number.isFinite(bestY)) return;
    const height = Math.max(0, bestY - f.y);
    if (height > 260) return;
    const fade = Math.max(0.08, 1 - height / 260);
    const rx = (28 * f.scaleX) * (0.55 + fade * 0.45);
    const ry = 7 * (0.5 + fade * 0.5);
    ctx.save();
    ctx.fillStyle = `rgba(12, 18, 32, ${0.38 * fade})`;
    ctx.beginPath();
    ctx.ellipse(f.x, bestY + 1, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    f: FighterState,
    time: number,
    showIndicators: boolean
  ): void {
    if (f.respawnTimer > 0) return;
    const def = CHARACTER_FORMS[f.formId];

    // Sculpted, smoothly blended articulated anime character rig!
    drawArticulatedFighter(ctx, f, def, time, showIndicators);

    // Respawn invulnerability halo
    if (f.invulnTimer > 0.6) {
      ctx.save();
      ctx.strokeStyle = f.slot === 0 ? '#67e8f9' : '#fca5a5';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y - 38, 38, 50, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Bespoke Anime Signature VFX in world-facing space!
    if (f.attack && (f.attack.phase === 'active' || f.attack.phase === 'windup')) {
      ctx.save();
      ctx.translate(f.x, f.y - 6);
      ctx.scale(f.facing, 1);
      this.drawSignatureVfx(ctx, f, time);
      ctx.restore();
    }

    if (showIndicators) {
      this.drawHeadIndicator(ctx, f);
    }
  }

  private drawSignatureVfx(ctx: CanvasRenderingContext2D, f: FighterState, time: number): void {
    const atk = f.attack!;
    if (atk.phase === 'windup') {
      if (atk.spec.style === 'beam' || atk.spec.style === 'sphere') {
        const pulse = 1 + Math.sin(time * 42) * 0.2;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const ox = atk.spec.style === 'beam' ? -10 : 24;
        const cg = ctx.createRadialGradient(ox, -36, 2, ox, -36, 34 * pulse);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.45, atk.accentColor);
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(ox, -36, 34 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    const { spec, accentColor, secondaryColor, timer } = atk;
    const sec = secondaryColor || '#ffffff';
    const progress = Math.min(1, (timer - spec.windup) / Math.max(0.01, spec.active));
    const alpha = Math.max(0.28, 1 - progress * 0.42);

    ctx.save();
    ctx.translate(spec.hitOffsetX, spec.hitOffsetY);
    ctx.globalAlpha = alpha;

    if (spec.style === 'beam') {
      // Volumetric Kamehameha / Hollow Purple / Final Flash plasma beam with spiraling energy helices!
      const len = spec.hitRadiusX * 2.18;
      const startX = -spec.hitRadiusX * 0.92;
      const h = spec.hitRadiusY * (1.28 + Math.sin(time * 52) * 0.14);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Outer soft bloom aura
      const bg = ctx.createLinearGradient(0, -h * 0.95, 0, h * 0.95);
      bg.addColorStop(0, `${accentColor}00`);
      bg.addColorStop(0.5, `${accentColor}aa`);
      bg.addColorStop(1, `${accentColor}00`);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(startX - 18, -h * 0.95, len + 34, h * 1.9, h * 0.6);
      ctx.fill();

      // Core plasma stream
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(startX, -h * 0.48, len, h * 0.96, h * 0.45);
      ctx.fill();
      ctx.fillStyle = sec;
      ctx.beginPath();
      ctx.roundRect(startX, -h * 0.28, len, h * 0.56, h * 0.25);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(startX + 4, -h * 0.14, len - 8, h * 0.28, h * 0.12);
      ctx.fill();

      // Spiraling plasma ribbons wrapping around the beam!
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      for (let s = 0; s < 2; s++) {
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const px = startX + (i / 14) * len;
          const py = Math.sin(i * 0.95 - time * 32 + s * Math.PI) * h * 0.42;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      // Flaring muzzle cone burst
      ctx.beginPath();
      ctx.arc(startX + 8, 0, h * 0.68, 0, Math.PI * 2);
      ctx.fillStyle = sec;
      ctx.fill();
      ctx.restore();
    } else if (spec.style === 'slashes') {
      // Layered razor crescent slash lattice with additive white-hot impact flash!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI + progress * 0.9;
        ctx.save();
        ctx.rotate(ang);
        ctx.strokeStyle = i % 2 === 0 ? accentColor : sec;
        ctx.lineWidth = (spec.isHeavy ? 11 : 6) * (1 - progress * 0.45);
        ctx.beginPath();
        ctx.moveTo(-spec.hitRadiusX * 0.92, (i - 2.5) * 14);
        ctx.quadraticCurveTo(0, (i - 2.5) * 14 - 16, spec.hitRadiusX * 0.92, (i - 2.5) * 14);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6 * (1 - progress * 0.4);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    } else if (spec.style === 'sphere') {
      // Swirling vortex Rasengan / Lapse: Blue / Spirit Bomb with orbital lensing rings!
      const r = Math.max(spec.hitRadiusX, spec.hitRadiusY) * (0.8 + progress * 0.34);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sg = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.4);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.35, accentColor);
      sg.addColorStop(0.75, `${sec}66`);
      sg.addColorStop(1, `${accentColor}00`);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.4, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : sec;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.55 + i * 0.2), time * (16 + i * 5) + i * 2, time * (16 + i * 5) + i * 2 + Math.PI * 1.3);
        ctx.stroke();
      }
      ctx.restore();
    } else if (spec.style === 'lightning') {
      // Branching Chidori / Kirin electric arcs with additive bloom!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      const top = -spec.hitRadiusY * 1.15;
      const bot = spec.hitRadiusY * 0.95;
      for (let b = 0; b < 3; b++) {
        ctx.strokeStyle = b === 0 ? accentColor : b === 1 ? sec : '#ffffff';
        ctx.lineWidth = b === 0 ? 14 : b === 1 ? 7 : 3;
        ctx.beginPath();
        ctx.moveTo(b * 8 - 8, top);
        for (let i = 1; i <= 6; i++) {
          const jitter = Math.sin(time * 75 + i * 4.7 + b * 2.3) * 26;
          ctx.lineTo(jitter, top + ((bot - top) * i) / 6);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else if (spec.style === 'flames') {
      // Multi-layered roaring Hinokami / Furnace / Blood Demon flames!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2 + progress * 2.6;
        const dist = (0.3 + (i % 3) * 0.25) * spec.hitRadiusX;
        const rx = Math.cos(ang) * dist;
        const ry = Math.sin(ang) * spec.hitRadiusY * 0.65;
        const fr = 22 + (1 - progress) * 26;
        const fg = ctx.createRadialGradient(rx, ry, 2, rx, ry, fr);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.35, sec);
        fg.addColorStop(0.75, accentColor);
        fg.addColorStop(1, `${accentColor}00`);
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(rx, ry, fr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (spec.style === 'water') {
      // Swirling cresting Japanese ukiyo-e water torrent arcs!
      const wr = Math.max(spec.hitRadiusX, spec.hitRadiusY) * 0.85;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 0 ? '#0369a1' : i === 1 ? accentColor : '#e0f2fe';
        ctx.lineWidth = i === 0 ? 18 : i === 1 ? 11 : 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, wr - i * 5, progress * 8 + i * 0.4, progress * 8 + i * 0.4 + Math.PI * 1.55);
        ctx.stroke();
      }
    } else if (spec.style === 'barrage') {
      // High-speed anime fist impact flurry with shockwave cones!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const px = -18 + ((i * 22 + progress * 64) % Math.max(40, spec.hitRadiusX * 1.15));
        const py = Math.sin(time * 58 + i * 2.1) * 28;
        ctx.strokeStyle = i % 2 === 0 ? accentColor : '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px, py, 20, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = i % 2 === 0 ? accentColor : sec;
        ctx.beginPath();
        ctx.ellipse(px + 8, py, 11, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (spec.style === 'slam' || spec.style === 'burst') {
      // Double shockwave blast rings + radial bloom!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rx = spec.hitRadiusX * (0.65 + progress * 0.55);
      const ry = spec.hitRadiusY * (0.6 + progress * 0.45);
      const sg = ctx.createRadialGradient(0, 0, 6, 0, 0, rx);
      sg.addColorStop(0, `${sec}aa`);
      sg.addColorStop(0.55, `${accentColor}66`);
      sg.addColorStop(1, `${accentColor}00`);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (spec.isHeavy ? 9 : 5) * (1 - progress * 0.6);
      ctx.stroke();
      ctx.restore();
    } else if (spec.style === 'spin') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sr = Math.max(spec.hitRadiusX, spec.hitRadiusY) * 0.88;
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 11 * (1 - progress * 0.4);
      ctx.beginPath();
      ctx.arc(0, 0, sr, progress * 7, progress * 7 + Math.PI * 1.55);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.8;
      ctx.stroke();
      ctx.restore();
    } else if (spec.style === 'lunge') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const lg = ctx.createLinearGradient(-spec.hitRadiusX * 0.8, 0, spec.hitRadiusX * 1.1, 0);
      lg.addColorStop(0, `${accentColor}00`);
      lg.addColorStop(0.6, accentColor);
      lg.addColorStop(1, '#ffffff');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(-spec.hitRadiusX * 0.9, -spec.hitRadiusY * 0.55);
      ctx.lineTo(spec.hitRadiusX * 1.15, 0);
      ctx.lineTo(-spec.hitRadiusX * 0.9, spec.hitRadiusY * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      // Sculpted glowing anime crescent slash arc!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = (spec.isHeavy ? 18 : 11) * (1 - progress * 0.45);
      ctx.beginPath();
      ctx.ellipse(-6, 0, spec.hitRadiusX, spec.hitRadiusY, -0.2, -Math.PI * 0.58, Math.PI * 0.58);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (spec.isHeavy ? 7 : 4) * (1 - progress * 0.35);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawHeadIndicator(ctx: CanvasRenderingContext2D, f: FighterState): void {
    const def = CHARACTER_FORMS[f.formId];
    const label = `${f.slot === 0 ? 'P1' : f.isAI ? 'CPU' : 'P2'} · ${def.name}`;
    const color = f.slot === 0 ? '#38bdf8' : '#fb7185';
    const y = f.y - f.h - 54;
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#161b2a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f.x - 6, y - 4);
    ctx.lineTo(f.x + 6, y - 4);
    ctx.lineTo(f.x, y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#161b2a';
    ctx.lineWidth = 3;
    ctx.strokeText(label, f.x, y - 8);
    ctx.fillText(label, f.x, y - 8);
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    // Pass 1: Non-additive solid/debris particles for grounded weight
    ctx.save();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!p.active) continue;
      if (p.kind !== 'debris' && p.kind !== 'circle') continue;
      const t = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = p.alpha * t;

      if (p.kind === 'debris') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#181d2b';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-p.size * 0.7, -p.size * 0.45, p.size * 1.4, p.size * 0.9);
        ctx.strokeRect(-p.size * 0.7, -p.size * 0.45, p.size * 1.4, p.size * 0.9);
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + t * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Pass 2: Glowing additive bloom particles (sparks, embers, orbs, shockwave rings, slash shards!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!p.active) continue;
      if (p.kind === 'debris' || p.kind === 'circle') continue;
      const t = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = p.alpha * t;

      if (p.kind === 'ring') {
        const rad = p.size * (1.9 - t * 0.95);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, 6.5 * t);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.8, 2.2 * t);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad * 0.94, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'spark') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 2.4, Math.max(1.4, p.size * 0.34), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(p.size * 0.5, 0, p.size * 1.1, Math.max(0.8, p.size * 0.16), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'ember' || p.kind === 'orb') {
        const r = p.size * (p.kind === 'ember' ? 0.65 + t * 0.75 : 0.8 + t * 0.6);
        ctx.globalAlpha = p.alpha * t * 0.42;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = p.alpha * t;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'slash') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, 4 * t);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 2.4, -0.7, 0.7);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawKoEffect(ctx: CanvasRenderingContext2D, ko: KoEffect): void {
    const t = Math.max(0, ko.timer / ko.maxTimer);
    ctx.save();
    ctx.translate(ko.x, ko.y);
    const angle = Math.atan2(-ko.dirY, -ko.dirX);
    ctx.rotate(angle);
    ctx.globalAlpha = t;

    const len = 980 * (0.5 + (1 - t) * 0.5);
    const width = 120 * t;
    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.25, ko.color);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -width * 0.5);
    ctx.lineTo(len, -width * 1.15);
    ctx.lineTo(len, width * 1.15);
    ctx.lineTo(0, width * 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8 * t;
    ctx.beginPath();
    ctx.arc(0, 0, (1 - t) * 190 + 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawCallout(ctx: CanvasRenderingContext2D, c: Callout): void {
    const t = Math.max(0, c.life / c.maxLife);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.scale * (0.9 + (1 - t) * 0.22), c.scale * (0.9 + (1 - t) * 0.22));
    ctx.globalAlpha = Math.min(1, t * 2);
    ctx.font = '800 22px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#161b2a';
    ctx.lineWidth = 5;
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }

  private drawOffscreenIndicators(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    scale: number,
    shakeX: number,
    shakeY: number,
    state: RenderState
  ): void {
    const margin = 44;
    for (const f of state.fighters) {
      if (f.respawnTimer > 0) continue;
      const sx = (f.x - state.camera.x) * scale + viewportW * 0.5 + shakeX;
      const sy = (f.y - 32 - state.camera.y) * scale + viewportH * 0.52 + shakeY;

      const out = sx < 10 || sx > viewportW - 10 || sy < 10 || sy > viewportH - 10;
      if (!out) continue;

      const cx = Math.max(margin, Math.min(viewportW - margin, sx));
      const cy = Math.max(margin + 58, Math.min(viewportH - margin, sy));
      const color = f.slot === 0 ? '#38bdf8' : '#fb7185';
      const ang = Math.atan2(sy - cy, sx - cx);
      const def = CHARACTER_FORMS[f.formId];

      ctx.save();
      ctx.translate(cx, cy);
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.strokeStyle = '#161b2a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(30, 0);
      ctx.lineTo(18, -9);
      ctx.lineTo(18, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#1c2438';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();

      const img = this.duoImages.get(f.animeId);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, 19, 0, Math.PI * 2);
        ctx.clip();
        const sxCrop = def.side === 'left' ? 0 : img.naturalWidth * 0.5;
        ctx.drawImage(img, sxCrop, 0, img.naturalWidth * 0.5, img.naturalHeight, -19, -19, 38, 38);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  private drawUltimateBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    ult: ActiveUltimate,
    time: number
  ): void {
    const { spec } = ult;
    // Transformation ultimates stay bright & readable on the live stage!
    if (spec.type === 'transform') return;

    ctx.save();
    // Aimed ultimates use a lighter tint so players clearly see aim lines & dodge space
    if (ult.inAimPhase) {
      ctx.fillStyle = 'rgba(10, 16, 30, 0.34)';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      return;
    }

    if (spec.kind === 'unlimited_void') {
      // Cosmic black void + swirling infinite eye rings & starlight!
      ctx.fillStyle = 'rgba(4, 7, 18, 0.88)';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i % 2 === 0 ? '#38bdf8' : '#a855f7';
        ctx.globalAlpha = 0.28 + Math.sin(time * 6 + i) * 0.1;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.48, 120 + i * 95 + Math.sin(time * 4 + i) * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#e0f2fe';
      ctx.globalAlpha = 0.75;
      for (let i = 0; i < 42; i++) {
        const sx = (i * 197 + time * 90) % w;
        const sy = (i * 131 + Math.sin(time + i) * 20 + h) % h;
        ctx.fillRect(sx, sy, 2.5, 2.5);
      }
    } else if (spec.kind === 'malevolent_shrine') {
      ctx.fillStyle = 'rgba(32, 4, 8, 0.82)';
      ctx.fillRect(0, 0, w, h);
      // Towering dark pagoda shrine silhouette center-stage
      ctx.fillStyle = '#140507';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      const cx = w * 0.5;
      const by = h * 0.78;
      ctx.fillRect(cx - 120, by - 220, 240, 220);
      ctx.beginPath();
      ctx.moveTo(cx - 210, by - 210);
      ctx.lineTo(cx, by - 310);
      ctx.lineTo(cx + 210, by - 210);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 170, by - 120);
      ctx.lineTo(cx, by - 190);
      ctx.lineTo(cx + 170, by - 120);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (spec.kind === 'bajrang_gun') {
      ctx.fillStyle = 'rgba(245, 248, 255, 0.42)';
      ctx.fillRect(0, 0, w, h);
    } else if (spec.kind === 'sun_thirteenth') {
      ctx.fillStyle = 'rgba(42, 10, 4, 0.56)';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w * 0.5, h * 0.45);
      ctx.rotate(time * 0.7);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, 210, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = `${spec.secondaryColor}58`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  private drawUltimateOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scale: number,
    shakeX: number,
    shakeY: number,
    state: RenderState
  ): void {
    const ult = state.activeUltimate;
    if (!ult) return;
    const { spec } = ult;
    const def = CHARACTER_FORMS[ult.formId];

    // 1. Cut-In Freeze-Frame Anime Banner!
    if (ult.inCutIn) {
      ctx.save();
      ctx.fillStyle = 'rgba(8, 12, 24, 0.72)';
      ctx.fillRect(0, 0, w, h);

      // Diagonal speed lines radiating from center
      ctx.strokeStyle = spec.primaryColor;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.45;
      for (let i = 0; i < 20; i++) {
        const ang = (i / 20) * Math.PI * 2 + ult.timer * 1.4;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + Math.cos(ang) * 140, h * 0.5 + Math.sin(ang) * 140);
        ctx.lineTo(w * 0.5 + Math.cos(ang) * Math.max(w, h), h * 0.5 + Math.sin(ang) * Math.max(w, h));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Central slanted anime cut-in strip
      const bandH = 190;
      const bandY = h * 0.5 - bandH * 0.5;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = spec.primaryColor;
      ctx.lineWidth = 5;
      ctx.fillRect(0, bandY, w, bandH);
      ctx.beginPath();
      ctx.moveTo(0, bandY);
      ctx.lineTo(w, bandY);
      ctx.moveTo(0, bandY + bandH);
      ctx.lineTo(w, bandY + bandH);
      ctx.stroke();

      // Caster's cropped split-duo portrait inside cut-in!
      const img = this.duoImages.get(ult.animeId);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(w * 0.14, bandY + 4, 210, bandH - 8);
        ctx.clip();
        const sxCrop = def.side === 'left' ? 0 : img.naturalWidth * 0.5;
        ctx.drawImage(img, sxCrop, 0, img.naturalWidth * 0.5, img.naturalHeight, w * 0.14, bandY - 12, 210, 210);
        ctx.restore();
      }

      // Giant title lockup
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '800 20px "JetBrains Mono", monospace';
      ctx.fillStyle = spec.primaryColor;
      ctx.fillText(spec.subtitle, w * 0.14 + 245, bandY + 62);

      ctx.font = '800 62px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#161b2a';
      ctx.strokeText(spec.name.toUpperCase(), w * 0.14 + 245, bandY + 120);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(spec.name.toUpperCase(), w * 0.14 + 245, bandY + 120);
      ctx.restore();
      return;
    }

    // 2. Transform ultimate finishes with world burst (no overlay)
    if (spec.type === 'transform') return;

    const toScreenX = (wx: number) => (wx - state.camera.x) * scale + w * 0.5 + shakeX;
    const toScreenY = (wy: number) => (wy - state.camera.y) * scale + h * 0.52 + shakeY;

    const tx = toScreenX(ult.targetX);
    const ty = toScreenY(ult.targetY - 32);
    const ox = toScreenX(ult.originX);
    const oy = toScreenY(ult.originY);
    const ax = toScreenX(ult.aimX);
    const ay = toScreenY(ult.aimY);

    const activeElapsed = ult.timer - spec.cutInDuration;
    const aimDur = spec.aimDuration ?? 0.9;
    const fireElapsed = Math.max(0, activeElapsed - aimDur);
    const fireDur = Math.max(0.45, spec.duration - spec.cutInDuration - aimDur);
    const fp = Math.min(1, fireElapsed / fireDur);

    ctx.save();

    // 2a. Aim Telegraph Reticle / Laser Line (player steers aim while target can dodge!)
    if (ult.inAimPhase) {
      const pulse = 0.65 + Math.sin(state.time * 28) * 0.25;
      if (spec.kind === 'bajrang_gun') {
        const dropW = 216 * scale;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
        ctx.fillRect(ax - dropW * 0.5, 0, dropW, ay + 24);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(ax - dropW * 0.5, 0);
        ctx.lineTo(ax - dropW * 0.5, ay + 24);
        ctx.moveTo(ax + dropW * 0.5, 0);
        ctx.lineTo(ax + dropW * 0.5, ay + 24);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ax, ay - 16, 86 * scale * (0.94 + pulse * 0.08), 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '800 18px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#161b2a';
        ctx.lineWidth = 5;
        ctx.strokeText('AIM ← →', ax, ay - 120 * scale);
        ctx.fillStyle = '#ffd452';
        ctx.fillText('AIM ← →', ax, ay - 120 * scale);
      } else {
        const len = 760 * scale;
        const halfCorridor = (spec.kind === 'hakai_supernova' ? 84 : 62) * scale;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(ult.aimAngle);
        ctx.fillStyle = `${spec.primaryColor}2a`;
        ctx.fillRect(0, -halfCorridor, len, halfCorridor * 2);
        ctx.strokeStyle = spec.primaryColor;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 3.5;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -halfCorridor);
        ctx.lineTo(len, -halfCorridor);
        ctx.moveTo(0, halfCorridor);
        ctx.lineTo(len, halfCorridor);
        ctx.stroke();
        // Aim chevron arrow tip
        ctx.fillStyle = spec.primaryColor;
        ctx.beginPath();
        ctx.moveTo(110 * scale, 0);
        ctx.lineTo(84 * scale, -14 * scale);
        ctx.lineTo(84 * scale, 14 * scale);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.font = '800 16px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#161b2a';
        ctx.lineWidth = 5;
        ctx.strokeText('AIM WASD', ox, oy - 72 * scale);
        ctx.fillStyle = '#ffd452';
        ctx.fillText('AIM WASD', ox, oy - 72 * scale);
      }
      ctx.restore();
      return;
    }

    // 2b. Sure-Hit Domain Expansions & Fired Aimed Ultimate Effects
    if (spec.kind === 'malevolent_shrine') {
      // Relentless crisscrossing arena-wide slashes!
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const y0 = h * 0.12 + ((i * 117 + state.time * 420) % (h * 0.72));
        ctx.strokeStyle = i % 2 === 0 ? '#ef4444' : '#ffffff';
        ctx.lineWidth = i % 2 === 0 ? 7 : 3;
        ctx.beginPath();
        ctx.moveTo(0, y0 - 40);
        ctx.lineTo(w, y0 + 55);
        ctx.stroke();
      }
    } else if (spec.kind === 'unlimited_void') {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(tx, ty, 52 + Math.sin(state.time * 24) * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(tx, ty, 98, state.time * 8, state.time * 8 + Math.PI * 1.4);
      ctx.stroke();
    } else if (spec.kind === 'susanoo_arrow' || spec.kind === 'ui_kamehameha') {
      // Rotated energy lance / Kamehameha beam shooting strictly along aimed angle!
      const len = 780 * scale;
      const beamH = (spec.kind === 'ui_kamehameha' ? 68 : 44) * scale + Math.sin(state.time * 38) * 10;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(ult.aimAngle);
      ctx.fillStyle = spec.primaryColor;
      ctx.fillRect(0, -beamH * 0.5, len, beamH);
      ctx.fillStyle = spec.secondaryColor;
      ctx.fillRect(0, -beamH * 0.3, len, beamH * 0.6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, -beamH * 0.16, len, beamH * 0.32);
      ctx.restore();
    } else if (spec.kind === 'dragon_damnation' || spec.kind === 'sun_thirteenth') {
      // Sweeping green dragon / blazing sun slash ribbon along aimed angle!
      const len = 760 * scale;
      const ribbonH = (74 + Math.sin(state.time * 32) * 16) * scale;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(ult.aimAngle);
      ctx.strokeStyle = spec.primaryColor;
      ctx.lineWidth = 14 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const px = (i / 16) * len;
        const py = Math.sin(i * 0.8 + state.time * 24) * ribbonH * 0.38;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5 * scale;
      ctx.stroke();
      ctx.restore();
    } else if (spec.kind === 'bajrang_gun') {
      // Giant Haki fist slamming straight down onto aimed X position!
      const fistY = -120 + Math.min(1, fp * 1.9) * (ay + 80);
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(ax, fistY, 108 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ax - 22 * scale, fistY - 24 * scale, 42 * scale, -2.5, -1.2);
      ctx.stroke();
    } else if (spec.kind === 'hakai_supernova') {
      // Traveling purple-gold destruction sphere moving along aimed angle!
      const r = 88 * scale;
      ctx.fillStyle = '#9333ea';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(ax, ay, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.arc(ax, ay, r * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
