import type { CharacterFormDefinition, FighterState } from './types';
import { getDamageTier, getDamageTierColor } from './rules';

interface Vec2 {
  x: number;
  y: number;
}

/** Articulated skeletal joint angles (in radians) for smooth Blender-style pose blending. */
interface FighterPose {
  hipY: number;
  torsoLean: number;
  headTilt: number;
  backUpperArm: number;
  backForearm: number;
  frontUpperArm: number;
  frontForearm: number;
  backThigh: number;
  backShin: number;
  frontThigh: number;
  frontShin: number;
  coatFlare: number;
  weaponAngle: number;
  armStretch: number;
  scaleBiasX: number;
  scaleBiasY: number;
}

interface RigMemory {
  pose: FighterPose;
  trail: Array<{ x: number; y: number; color: string; life: number }>;
  lastTime: number;
  lastX: number;
  lastY: number;
}

const rigMemories = new Map<number, RigMemory>();

const DEFAULT_POSE: FighterPose = {
  hipY: -26,
  torsoLean: 0.08,
  headTilt: -0.04,
  backUpperArm: 0.65,
  backForearm: -0.85,
  frontUpperArm: 0.25,
  frontForearm: -0.95,
  backThigh: 0.35,
  backShin: 0.15,
  frontThigh: -0.35,
  frontShin: 0.22,
  coatFlare: 0.12,
  weaponAngle: 0.2,
  armStretch: 0,
  scaleBiasX: 1,
  scaleBiasY: 1,
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function blendPose(cur: FighterPose, target: FighterPose, t: number): void {
  cur.hipY = lerp(cur.hipY, target.hipY, t);
  cur.torsoLean = lerp(cur.torsoLean, target.torsoLean, t);
  cur.headTilt = lerp(cur.headTilt, target.headTilt, t);
  cur.backUpperArm = lerp(cur.backUpperArm, target.backUpperArm, t);
  cur.backForearm = lerp(cur.backForearm, target.backForearm, t);
  cur.frontUpperArm = lerp(cur.frontUpperArm, target.frontUpperArm, t);
  cur.frontForearm = lerp(cur.frontForearm, target.frontForearm, t);
  cur.backThigh = lerp(cur.backThigh, target.backThigh, t);
  cur.backShin = lerp(cur.backShin, target.backShin, t);
  cur.frontThigh = lerp(cur.frontThigh, target.frontThigh, t);
  cur.frontShin = lerp(cur.frontShin, target.frontShin, t);
  cur.coatFlare = lerp(cur.coatFlare, target.coatFlare, t);
  cur.weaponAngle = lerp(cur.weaponAngle, target.weaponAngle, t);
  cur.armStretch = lerp(cur.armStretch, target.armStretch, t * 1.4);
  cur.scaleBiasX = lerp(cur.scaleBiasX, target.scaleBiasX, t);
  cur.scaleBiasY = lerp(cur.scaleBiasY, target.scaleBiasY, t);
}

function computeTargetPose(
  f: FighterState,
  def: CharacterFormDefinition,
  time: number
): FighterPose {
  const speed = Math.abs(f.vx);
  const breath = Math.sin(time * 4.2 + f.idlePhase);

  // 1. Hitstun recoil pose (thrown backward with arched spine!)
  if (f.hitstunTimer > 0) {
    return {
      hipY: -25,
      torsoLean: -0.58,
      headTilt: -0.35,
      backUpperArm: -1.45,
      backForearm: -0.5,
      frontUpperArm: -0.95,
      frontForearm: -0.8,
      backThigh: 0.65,
      backShin: 0.9,
      frontThigh: -0.25,
      frontShin: 0.75,
      coatFlare: 0.85,
      weaponAngle: -1.1,
      armStretch: 0,
      scaleBiasX: 1.08,
      scaleBiasY: 0.92,
    };
  }

  // 2. Dodge / Dash blink pose
  if (f.dodgeTimer > 0 && !f.isSpotDodge) {
    return {
      hipY: -22,
      torsoLean: 0.68,
      headTilt: -0.35,
      backUpperArm: 1.35,
      backForearm: -0.3,
      frontUpperArm: 1.1,
      frontForearm: -0.4,
      backThigh: 0.9,
      backShin: 0.35,
      frontThigh: -0.65,
      frontShin: 0.85,
      coatFlare: 1.0,
      weaponAngle: 0.9,
      armStretch: 0,
      scaleBiasX: 1.14,
      scaleBiasY: 0.88,
    };
  }

  // 3. Attack / Signature Keyframe Poses (windup -> active -> recovery!)
  if (f.attack) {
    const { phase, spec, timer, moveId } = f.attack;
    const poseType = spec.pose;
    const ap =
      phase === 'active'
        ? Math.min(1, (timer - spec.windup) / Math.max(0.02, spec.active))
        : phase === 'windup'
        ? Math.min(1, timer / Math.max(0.02, spec.windup))
        : 0;

    if (phase === 'windup') {
      if (spec.style === 'beam' || spec.style === 'sphere') {
        // Deep horse-stance charge (Kamehameha / Hollow Purple / Final Flash!)
        return {
          hipY: -21,
          torsoLean: -0.22,
          headTilt: 0.16,
          backUpperArm: 1.85,
          backForearm: -1.35,
          frontUpperArm: 1.65,
          frontForearm: -1.2,
          backThigh: 0.65,
          backShin: 0.45,
          frontThigh: -0.65,
          frontShin: 0.52,
          coatFlare: 0.58,
          weaponAngle: -0.6,
          armStretch: 0,
          scaleBiasX: 1.06,
          scaleBiasY: 0.94,
        };
      }
      if (poseType === 'slam' || spec.isGroundPound) {
        return {
          hipY: -27,
          torsoLean: -0.3,
          headTilt: 0.15,
          backUpperArm: -2.2,
          backForearm: -0.35,
          frontUpperArm: -2.35,
          frontForearm: -0.4,
          backThigh: 0.45,
          backShin: 0.65,
          frontThigh: -0.35,
          frontShin: 0.55,
          coatFlare: 0.5,
          weaponAngle: -1.6,
          armStretch: 0,
          scaleBiasX: 0.92,
          scaleBiasY: 1.08,
        };
      }
      // Coiled draw-back windup for punches, kicks, and iaijutsu slashes
      return {
        hipY: -22,
        torsoLean: -0.34,
        headTilt: 0.24,
        backUpperArm: 1.15,
        backForearm: -1.25,
        frontUpperArm: 1.25,
        frontForearm: -1.15,
        backThigh: 0.58,
        backShin: 0.38,
        frontThigh: -0.58,
        frontShin: 0.48,
        coatFlare: 0.42,
        weaponAngle: -1.35,
        armStretch: 0,
        scaleBiasX: 1.05,
        scaleBiasY: 0.95,
      };
    }

    if (phase === 'active') {
      if (spec.style === 'beam') {
        // Explosive twin-palm forward beam thrust!
        return {
          hipY: -22,
          torsoLean: 0.32,
          headTilt: -0.18,
          backUpperArm: -0.05,
          backForearm: -0.12,
          frontUpperArm: 0.05,
          frontForearm: -0.05,
          backThigh: 0.72,
          backShin: 0.28,
          frontThigh: -0.68,
          frontShin: 0.46,
          coatFlare: 0.95,
          weaponAngle: 0,
          armStretch: 4,
          scaleBiasX: 1.06,
          scaleBiasY: 0.96,
        };
      }
      if (poseType === 'kick' || (moveId === 'dsig' && def.id === 'nezuko')) {
        // High dynamic snapping flying kick!
        return {
          hipY: -26,
          torsoLean: -0.52,
          headTilt: 0.38,
          backUpperArm: 0.85,
          backForearm: -1.2,
          frontUpperArm: -0.55,
          frontForearm: -1.15,
          backThigh: 0.38,
          backShin: 0.55,
          frontThigh: -1.48,
          frontShin: 0.08,
          coatFlare: 0.85,
          weaponAngle: -0.2,
          armStretch: 0,
          scaleBiasX: 1.08,
          scaleBiasY: 0.96,
        };
      }
      if (spec.style === 'upper' || spec.style === 'pillar') {
        return {
          hipY: -28,
          torsoLean: -0.16,
          headTilt: -0.18,
          backUpperArm: 0.9,
          backForearm: -0.9,
          frontUpperArm: -1.65,
          frontForearm: -0.22,
          backThigh: 0.45,
          backShin: 0.7,
          frontThigh: -0.82,
          frontShin: 0.75,
          coatFlare: 0.72,
          weaponAngle: -1.45,
          armStretch: 6,
          scaleBiasX: 0.92,
          scaleBiasY: 1.12,
        };
      }
      if (poseType === 'slam' || spec.isGroundPound) {
        return {
          hipY: -22,
          torsoLean: 0.56,
          headTilt: -0.2,
          backUpperArm: 0.85,
          backForearm: 0.15,
          frontUpperArm: 0.95,
          frontForearm: 0.12,
          backThigh: 0.55,
          backShin: 0.6,
          frontThigh: -0.55,
          frontShin: 0.45,
          coatFlare: 0.95,
          weaponAngle: 1.15,
          armStretch: 4,
          scaleBiasX: 1.1,
          scaleBiasY: 0.92,
        };
      }
      if (spec.style === 'barrage') {
        // Rapid alternating twin-arm punch flurry!
        const alt = Math.sin(time * 58);
        return {
          hipY: -24,
          torsoLean: 0.34,
          headTilt: -0.16,
          backUpperArm: -0.08 + alt * 0.42,
          backForearm: -0.2 + alt * 0.25,
          frontUpperArm: -0.05 - alt * 0.42,
          frontForearm: -0.15 - alt * 0.25,
          backThigh: 0.58,
          backShin: 0.28,
          frontThigh: -0.55,
          frontShin: 0.42,
          coatFlare: 0.8,
          weaponAngle: 0.05,
          armStretch: 12 + Math.abs(alt) * 10,
          scaleBiasX: 1.05,
          scaleBiasY: 0.96,
        };
      }
      if (spec.style === 'spin' || spec.style === 'water') {
        const spinTilt = Math.sin(ap * Math.PI * 2) * 0.45;
        return {
          hipY: -25,
          torsoLean: 0.25 + spinTilt,
          headTilt: -0.18,
          backUpperArm: -0.9,
          backForearm: -0.25,
          frontUpperArm: 0.25 + Math.cos(ap * Math.PI * 2) * 1.1,
          frontForearm: -0.15,
          backThigh: 0.72,
          backShin: 0.48,
          frontThigh: -0.68,
          frontShin: 0.42,
          coatFlare: 1.0,
          weaponAngle: ap * Math.PI * 2.5,
          armStretch: 0,
          scaleBiasX: 1.04,
          scaleBiasY: 0.96,
        };
      }
      if (poseType === 'float' || poseType === 'point' || poseType === 'crossed') {
        // Poised Gojo / Sukuna signature gesture cast!
        return {
          hipY: -27,
          torsoLean: 0.08,
          headTilt: -0.08,
          backUpperArm: 0.72,
          backForearm: -1.15,
          frontUpperArm: -0.12,
          frontForearm: -0.18,
          backThigh: 0.25,
          backShin: 0.22,
          frontThigh: -0.28,
          frontShin: 0.24,
          coatFlare: 0.65,
          weaponAngle: 0.05,
          armStretch: 0,
          scaleBiasX: 1,
          scaleBiasY: 1,
        };
      }
      // Powerful forward punch / katana cleave / Gum-Gum Pistol stretch!
      const isStretch = def.id === 'luffy' && moveId === 'ssig';
      return {
        hipY: -23,
        torsoLean: 0.42,
        headTilt: -0.22,
        backUpperArm: 1.15,
        backForearm: -0.85,
        frontUpperArm: -0.08 + ap * 0.25,
        frontForearm: -0.05,
        backThigh: 0.78,
        backShin: 0.22,
        frontThigh: -0.72,
        frontShin: 0.48,
        coatFlare: 0.92,
        weaponAngle: -0.85 + ap * 2.1,
        armStretch: isStretch ? 56 : 0,
        scaleBiasX: 1.08,
        scaleBiasY: 0.94,
      };
    }

    // Recovery follow-through
    return {
      hipY: -25,
      torsoLean: 0.22,
      headTilt: -0.1,
      backUpperArm: 0.65,
      backForearm: -0.7,
      frontUpperArm: 0.42,
      frontForearm: -0.55,
      backThigh: 0.45,
      backShin: 0.28,
      frontThigh: -0.45,
      frontShin: 0.35,
      coatFlare: 0.36,
      weaponAngle: 0.65,
      armStretch: 0,
      scaleBiasX: 1,
      scaleBiasY: 1,
    };
  }

  // 4. Flight / Hover pose (Gojo Limitless / Goku Ki Flight!)
  if (f.flying) {
    const hover = Math.sin(time * 5.2 + f.idlePhase);
    return {
      hipY: -27 + hover * 1.5,
      torsoLean: Math.max(-0.22, Math.min(0.28, f.vx * 0.0007 * f.facing)),
      headTilt: -0.08,
      backUpperArm: 0.75 + hover * 0.08,
      backForearm: -1.1,
      frontUpperArm: 0.35 - hover * 0.08,
      frontForearm: -0.95,
      backThigh: 0.32,
      backShin: 0.48,
      frontThigh: -0.46,
      frontShin: 0.62,
      coatFlare: 0.55 + hover * 0.1,
      weaponAngle: 0.35,
      armStretch: 0,
      scaleBiasX: 1,
      scaleBiasY: 1,
    };
  }

  // 5. Airborne jump rise / fall / wall slide
  if (!f.grounded) {
    if (f.wallDir !== 0) {
      return {
        hipY: -26,
        torsoLean: -0.12,
        headTilt: 0.1,
        backUpperArm: -0.8,
        backForearm: -0.8,
        frontUpperArm: 0.3,
        frontForearm: -1.0,
        backThigh: -0.35,
        backShin: 0.7,
        frontThigh: 0.42,
        frontShin: 0.45,
        coatFlare: 0.35,
        weaponAngle: 0.3,
        armStretch: 0,
        scaleBiasX: 0.96,
        scaleBiasY: 1.04,
      };
    }
    const rising = f.vy < -40;
    return {
      hipY: rising ? -27 : -25,
      torsoLean: rising ? 0.18 : -0.1,
      headTilt: rising ? -0.12 : 0.12,
      backUpperArm: rising ? 0.95 : -0.85,
      backForearm: rising ? -0.8 : -0.45,
      frontUpperArm: rising ? -0.42 : -0.95,
      frontForearm: rising ? -1.1 : -0.5,
      backThigh: rising ? 0.55 : 0.25,
      backShin: rising ? 0.65 : 0.48,
      frontThigh: rising ? -0.85 : -0.48,
      frontShin: rising ? 0.95 : 0.58,
      coatFlare: rising ? 0.45 : 0.85,
      weaponAngle: rising ? -0.4 : 0.55,
      armStretch: 0,
      scaleBiasX: rising ? 0.94 : 1.02,
      scaleBiasY: rising ? 1.06 : 0.98,
    };
  }

  // 6. Grounded Sprint / Run cycle
  if (speed > 25) {
    const c = f.runCycle * 1.15;
    const s = Math.sin(c);
    const sAbs = Math.abs(Math.cos(c));
    const intensity = Math.min(1, speed / 300);
    return {
      hipY: -24.5 - sAbs * 2.5 * intensity,
      torsoLean: 0.32 * intensity,
      headTilt: -0.16 * intensity,
      backUpperArm: 0.4 + s * 0.92 * intensity,
      backForearm: -1.15,
      frontUpperArm: 0.4 - s * 0.92 * intensity,
      frontForearm: -1.1,
      backThigh: -s * 0.78 * intensity,
      backShin: Math.max(0.18, s * 0.85 + 0.32) * intensity,
      frontThigh: s * 0.78 * intensity,
      frontShin: Math.max(0.18, -s * 0.85 + 0.32) * intensity,
      coatFlare: 0.35 + intensity * 0.55,
      weaponAngle: 0.55 + s * 0.15,
      armStretch: 0,
      scaleBiasX: 1.02,
      scaleBiasY: 0.98,
    };
  }

  // 7. Heroic Idle Fighting Stance (bent athletic knees, raised guard, breathing chest!)
  return {
    hipY: -25.2 + breath * 1.3,
    torsoLean: 0.1 + breath * 0.025,
    headTilt: -0.06 - breath * 0.015,
    backUpperArm: 0.62 - breath * 0.04,
    backForearm: -1.18 + breath * 0.04,
    frontUpperArm: 0.22 + breath * 0.04,
    frontForearm: -1.25 - breath * 0.04,
    backThigh: 0.38,
    backShin: 0.24,
    frontThigh: -0.4,
    frontShin: 0.28,
    coatFlare: 0.14 + Math.sin(time * 2.8 + f.idlePhase) * 0.05,
    weaponAngle: 0.28 + breath * 0.04,
    armStretch: 0,
    scaleBiasX: 1,
    scaleBiasY: 1,
  };
}

/** Tapered cel-shaded muscle/sleeve limb capsule with highlight edge & shadow side. */
function drawTaperedLimb(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r0: number,
  r1: number,
  fill: string,
  shadowFill: string,
  rimColor: string,
  ink: string
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.beginPath();
  ctx.moveTo(x0 + nx * r0, y0 + ny * r0);
  ctx.lineTo(x1 + nx * r1, y1 + ny * r1);
  ctx.arc(x1, y1, r1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.lineTo(x0 - nx * r0, y0 - ny * r0);
  ctx.arc(x0, y0, r0, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.fill();

  // Cel shadow along underside/back half
  ctx.save();
  ctx.clip();
  ctx.fillStyle = shadowFill;
  ctx.beginPath();
  ctx.moveTo(x0 - nx * r0 * 0.15, y0 - ny * r0 * 0.15);
  ctx.lineTo(x1 - nx * r1 * 0.15, y1 - ny * r1 * 0.15);
  ctx.lineTo(x1 - nx * r1 * 1.4, y1 - ny * r1 * 1.4);
  ctx.lineTo(x0 - nx * r0 * 1.4, y0 - ny * r0 * 1.4);
  ctx.closePath();
  ctx.fill();

  // Subtle rim highlight along top/front edge
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x0 + nx * (r0 - 1.2), y0 + ny * (r0 - 1.2));
  ctx.lineTo(x1 + nx * (r1 - 1.2), y1 + ny * (r1 - 1.2));
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawBoot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  bootColor: string,
  accentColor: string,
  ink: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = bootColor;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-5.5, -2.5);
  ctx.lineTo(6.5, -2.5);
  ctx.quadraticCurveTo(13.5, 0, 12.5, 5);
  ctx.lineTo(-6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sole & ankle band trim
  ctx.fillStyle = accentColor;
  ctx.fillRect(-5, -2, 10, 2.5);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(-2, -1);
  ctx.lineTo(9, 1);
  ctx.lineTo(4, 3);
  ctx.lineTo(-3, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFist(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  ink: string,
  gloveTrim?: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fill;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(1, 0, r * 1.15, r * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Knuckle ridge & highlight
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.arc(r * 0.25, -r * 0.3, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  if (gloveTrim) {
    ctx.fillStyle = gloveTrim;
    ctx.fillRect(-r * 0.95, -r * 0.65, r * 0.55, r * 1.3);
  }
  ctx.restore();
}

function drawKatana(
  ctx: CanvasRenderingContext2D,
  angle: number,
  bladeColor: string,
  edgeColor: string,
  hiltColor: string,
  ink: string,
  length: number
): void {
  ctx.save();
  ctx.rotate(angle);
  // Tsuka hilt
  ctx.fillStyle = hiltColor;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.fillRect(-14, -2.5, 16, 5);
  ctx.strokeRect(-14, -2.5, 16, 5);
  // Tsuba guard
  ctx.fillStyle = '#facc15';
  ctx.fillRect(1, -6.5, 4, 13);
  ctx.strokeRect(1, -6.5, 4, 13);
  // Curved blade with fuller & edge shine
  ctx.fillStyle = bladeColor;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(5, -3);
  ctx.quadraticCurveTo(length * 0.55, -5.5, length, -2);
  ctx.lineTo(length + 7, 1.5);
  ctx.quadraticCurveTo(length * 0.55, 1.2, 5, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Razor edge glow highlight
  ctx.strokeStyle = edgeColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(6, 2);
  ctx.quadraticCurveTo(length * 0.55, 0.4, length + 6, 1.3);
  ctx.stroke();
  ctx.restore();
}

/** Renders a sculpted, cel-shaded, smoothly rigged anime fighter onto the world canvas. */
export function drawArticulatedFighter(
  ctx: CanvasRenderingContext2D,
  f: FighterState,
  def: CharacterFormDefinition,
  time: number,
  showIndicators: boolean
): void {
  let mem = rigMemories.get(f.slot);
  if (!mem) {
    mem = {
      pose: { ...DEFAULT_POSE },
      trail: [],
      lastTime: time,
      lastX: f.x,
      lastY: f.y,
    };
    rigMemories.set(f.slot, mem);
  }
  const dt = Math.max(0.001, Math.min(0.05, time - mem.lastTime || 1 / 60));
  mem.lastTime = time;
  if (Math.hypot(f.x - mem.lastX, f.y - mem.lastY) > 120) {
    mem.trail.length = 0;
  }
  mem.lastX = f.x;
  mem.lastY = f.y;

  const targetPose = computeTargetPose(f, def, time);
  const blendRate = f.attack ? 24 : f.dodgeTimer > 0 ? 28 : 15;
  const t = 1 - Math.exp(-blendRate * dt);
  blendPose(mem.pose, targetPose, t);
  const p = mem.pose;

  // Compute trail ribbon fade
  for (let i = mem.trail.length - 1; i >= 0; i--) {
    mem.trail[i].life -= dt * 4.8;
    if (mem.trail[i].life <= 0) mem.trail.splice(i, 1);
  }

  const isBlinkingInvuln = f.invulnTimer > 0 && Math.floor(time * 16) % 2 === 0;
  const isBaryon = f.transformKind === 'baryon' && f.transformTimer > 0;
  const isAwakened = f.transformKind === 'awakened_demon' && f.transformTimer > 0;
  const isHitFlash = f.hitFlashTimer > 0;
  const tierColor = getDamageTierColor(getDamageTier(f.damage));

  // Rich cel-shaded character palette (with transformations!)
  const bulk = def.build === 'heavy' ? 1.13 : def.build === 'agile' ? 0.94 : 1.0;
  const heroScale = 1.14;
  const ink = '#141826';
  const rimLight = isBaryon
    ? 'rgba(254, 240, 138, 0.85)'
    : isAwakened
    ? 'rgba(249, 168, 212, 0.8)'
    : 'rgba(255, 243, 214, 0.55)';
  const shadowOverlay = 'rgba(14, 20, 38, 0.34)';

  const primary = isHitFlash
    ? tierColor
    : isBaryon
    ? '#f97316'
    : isAwakened
    ? '#881337'
    : def.palette.primary;
  const secondary = isHitFlash
    ? '#ffffff'
    : isBaryon
    ? '#18181b'
    : isAwakened
    ? '#ec4899'
    : def.palette.secondary;
  const skin = isHitFlash ? tierColor : def.palette.skin;
  const hair = isHitFlash ? '#ffffff' : isBaryon ? '#fde047' : def.palette.hair;
  const accent = isHitFlash ? '#ffffff' : def.palette.accent;
  const scarfColor = f.wallSlipWarning > 0.5 ? '#ef3f3f' : isBaryon ? '#facc15' : def.palette.scarf;
  const bootColor = def.id === 'naruto' || def.id === 'goku' || def.id === 'vegeta' ? '#1e293b' : '#18181b';

  // --- World-space Weapon / Fist Ribbon Trail ---
  if (mem.trail.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < mem.trail.length; i++) {
      const a = mem.trail[i - 1];
      const b = mem.trail[i];
      ctx.globalAlpha = b.life * 0.58;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = (2 + b.life * 16) * (f.attack?.spec.isHeavy ? 1.25 : 0.85);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.globalAlpha = b.life * 0.72;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, b.life * 5);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- Aura Pillars, Flight Halo, Armor & Ready Rings ---
  if (f.swapFlashTimer > 0) {
    const tf = f.swapFlashTimer / 0.4;
    ctx.save();
    const grad = ctx.createLinearGradient(f.x - 45, f.y, f.x + 45, f.y);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, def.palette.aura);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = tf * 0.75;
    ctx.fillStyle = grad;
    ctx.fillRect(f.x - 62 * tf, f.y - 260, 124 * tf, 275);
    ctx.restore();
  }

  if (f.flying) {
    ctx.save();
    const pulse = 1 + Math.sin(time * 22) * 0.14;
    ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(f.x, f.y - 34, 8, f.x, f.y - 34, 62 * pulse);
    rg.addColorStop(0, `${def.palette.aura}55`);
    rg.addColorStop(1, `${def.palette.aura}00`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 34, 62 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = def.palette.aura;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y + 4, 34 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (isBaryon || isAwakened) {
    const auraBase = isBaryon ? '#f97316' : '#ec4899';
    const auraHot = isBaryon ? '#fef08a' : '#fda4af';
    const pulse = 1 + Math.sin(time * 26) * 0.12;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ag = ctx.createRadialGradient(f.x, f.y - 40, 10, f.x, f.y - 40, 74 * pulse);
    ag.addColorStop(0, `${auraHot}66`);
    ag.addColorStop(0.55, `${auraBase}44`);
    ag.addColorStop(1, `${auraBase}00`);
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 40, 56 * pulse, 74 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rising stylized chakra flame tongues
    for (let i = -3; i <= 3; i++) {
      const fx = f.x + i * 11 + Math.sin(time * 22 + i * 1.4) * 4;
      const fh = 26 + Math.abs(Math.sin(time * 20 + i * 2.1)) * 34;
      ctx.fillStyle = i % 2 === 0 ? auraHot : auraBase;
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.moveTo(fx - 7, f.y - 6);
      ctx.quadraticCurveTo(fx + Math.sin(time * 18 + i) * 8, f.y - 6 - fh * 0.55, fx, f.y - 6 - fh);
      ctx.quadraticCurveTo(fx - Math.sin(time * 18 + i) * 5, f.y - 6 - fh * 0.45, fx + 7, f.y - 6);
      ctx.fill();
    }
    ctx.restore();
  }

  if (f.armorActive) {
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - 90);
    ctx.lineTo(f.x + 40, f.y - 40);
    ctx.lineTo(f.x, f.y + 8);
    ctx.lineTo(f.x - 40, f.y - 40);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  if (f.ultimateMeter >= 100 && showIndicators) {
    ctx.save();
    const rp = 1 + Math.sin(time * 12) * 0.08;
    ctx.globalCompositeOperation = 'lighter';
    const ug = ctx.createRadialGradient(f.x, f.y - 40, 12, f.x, f.y - 40, 56 * rp);
    ug.addColorStop(0, `${def.ultimate.primaryColor}48`);
    ug.addColorStop(1, `${def.ultimate.primaryColor}00`);
    ctx.fillStyle = ug;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 40, 44 * rp, 60 * rp, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // --- Physics-Simulated Flowing Scarf / Belt Sash ---
  if (f.scarf.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 11.5;
    ctx.beginPath();
    ctx.moveTo(f.scarf[0].x, f.scarf[0].y - 6);
    for (let i = 1; i < f.scarf.length; i++) ctx.lineTo(f.scarf[i].x, f.scarf[i].y - 6);
    ctx.stroke();
    ctx.strokeStyle = scarfColor;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = rimLight;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // --- Enter Local Fighter Rig Space ---
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing * f.scaleX * p.scaleBiasX * heroScale, f.scaleY * p.scaleBiasY * heroScale);
  if (isBlinkingInvuln) ctx.globalAlpha = 0.65;
  if (f.dodgeTimer > 0) ctx.globalAlpha *= 0.62;

  // Compute FK Joint Coordinates in rig space
  const hipX = 0;
  const hipY = p.hipY;
  const torsoLen = 22.5;
  const shoulderX = hipX + Math.sin(p.torsoLean) * torsoLen;
  const shoulderY = hipY - Math.cos(p.torsoLean) * torsoLen;
  const headX = shoulderX + Math.sin(p.torsoLean + p.headTilt) * 12;
  const headY = shoulderY - Math.cos(p.torsoLean + p.headTilt) * 12.5;

  // Back & Front Leg FK
  const thighLen = 14.5;
  const shinLen = 13.5;
  const bKneeX = hipX - 3.5 + Math.sin(p.backThigh) * thighLen;
  const bKneeY = hipY + Math.cos(p.backThigh) * thighLen;
  const bFootX = bKneeX + Math.sin(p.backThigh - p.backShin) * shinLen;
  const bFootY = Math.min(0, bKneeY + Math.cos(p.backThigh - p.backShin) * shinLen);

  const fKneeX = hipX + 3.5 + Math.sin(p.frontThigh) * thighLen;
  const fKneeY = hipY + Math.cos(p.frontThigh) * thighLen;
  const fFootX = fKneeX + Math.sin(p.frontThigh - p.frontShin) * shinLen;
  const fFootY = Math.min(0, fKneeY + Math.cos(p.frontThigh - p.frontShin) * shinLen);

  // Back & Front Arm FK
  const uArmLen = 11.5;
  const fArmLen = 11.5 + p.armStretch;
  const bShX = shoulderX - 5 * bulk;
  const bShY = shoulderY + 3;
  const bElbowX = bShX + Math.cos(p.backUpperArm) * uArmLen;
  const bElbowY = bShY + Math.sin(p.backUpperArm) * uArmLen;
  const bHandX = bElbowX + Math.cos(p.backUpperArm + p.backForearm) * 11;
  const bHandY = bElbowY + Math.sin(p.backUpperArm + p.backForearm) * 11;

  const fShX = shoulderX + 5.5 * bulk;
  const fShY = shoulderY + 3;
  const fElbowX = fShX + Math.cos(p.frontUpperArm) * uArmLen;
  const fElbowY = fShY + Math.sin(p.frontUpperArm) * uArmLen;
  const fHandX = fElbowX + Math.cos(p.frontUpperArm + p.frontForearm) * fArmLen;
  const fHandY = fElbowY + Math.sin(p.frontUpperArm + p.frontForearm) * fArmLen;

  // Record sweeping weapon/fist trail point in world space during active attacks!
  if (f.attack && f.attack.phase === 'active') {
    const isSword = def.id === 'zoro' || def.id === 'tanjiro' || def.id === 'sasuke';
    const localTipX = isSword ? fHandX + Math.cos(p.weaponAngle) * 44 : fHandX;
    const localTipY = isSword ? fHandY + Math.sin(p.weaponAngle) * 44 : fHandY;
    const worldTip: Vec2 = {
      x: f.x + localTipX * f.facing * f.scaleX * p.scaleBiasX * heroScale,
      y: f.y + localTipY * f.scaleY * p.scaleBiasY * heroScale,
    };
    mem.trail.push({ x: worldTip.x, y: worldTip.y, color: f.attack.accentColor, life: 1 });
    if (mem.trail.length > 10) mem.trail.shift();
  }

  // Kurama Baryon Mode twin sculpted chakra fox tails!
  if (isBaryon && !isHitFlash) {
    for (let tIdx = 0; tIdx < 2; tIdx++) {
      const wave = Math.sin(time * 14 + tIdx * 1.8) * 13;
      const baseY = hipY - 2 - tIdx * 4;
      ctx.save();
      ctx.fillStyle = tIdx === 0 ? '#ea580c' : '#f97316';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(hipX - 6, baseY);
      ctx.bezierCurveTo(hipX - 28, baseY - 24 + wave, hipX - 48, baseY - 38 + wave * 1.2, hipX - 58, baseY - 22 + wave * 1.4);
      ctx.bezierCurveTo(hipX - 38, baseY - 6 + wave * 0.5, hipX - 24, baseY + 6, hipX - 4, baseY + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Back billowing coat/haori panel
  const flare = 12 + p.coatFlare * 16 + Math.sin(time * 7 + f.slot) * 3;
  ctx.fillStyle = secondary;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(hipX - 7 * bulk, hipY - 2);
  ctx.quadraticCurveTo(hipX - flare * 0.85, hipY + 9, hipX - flare, hipY + 19);
  ctx.lineTo(hipX + 5 * bulk, hipY + 15);
  ctx.lineTo(hipX + 7 * bulk, hipY - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Back Leg & Boot
  drawTaperedLimb(ctx, hipX - 3.5, hipY, bKneeX, bKneeY, 6.2 * bulk, 4.9 * bulk, secondary, shadowOverlay, rimLight, ink);
  drawTaperedLimb(ctx, bKneeX, bKneeY, bFootX, bFootY - 3, 4.8 * bulk, 3.8 * bulk, secondary, shadowOverlay, rimLight, ink);
  drawBoot(ctx, bFootX, bFootY - 3.5, -p.backShin * 0.25, bootColor, accent, ink);

  // Back Arm & Fist
  drawTaperedLimb(ctx, bShX, bShY, bElbowX, bElbowY, 4.9 * bulk, 4.0 * bulk, primary, shadowOverlay, rimLight, ink);
  drawTaperedLimb(ctx, bElbowX, bElbowY, bHandX, bHandY, 3.9 * bulk, 3.3 * bulk, def.id === 'vegeta' ? '#f8fafc' : def.id === 'luffy' ? skin : primary, shadowOverlay, rimLight, ink);
  drawFist(ctx, bHandX, bHandY, 3.9, def.id === 'vegeta' ? '#f8fafc' : skin, ink, def.id === 'goku' ? '#1d4ed8' : undefined);

  // Zoro's iconic 3-sword scabbards at hip!
  if (def.accessory === 'threeswords' && !isHitFlash) {
    for (let s = 0; s < 3; s++) {
      ctx.save();
      ctx.translate(hipX - 4, hipY - 1 + s * 3.5);
      ctx.rotate(-0.42 + s * 0.08);
      ctx.fillStyle = s === 0 ? '#f8fafc' : s === 1 ? '#1e293b' : '#7f1d1d';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.fillRect(-20, -2, 28, 4);
      ctx.strokeRect(-20, -2, 28, 4);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(6, -3.5, 2.5, 7);
      ctx.restore();
    }
  }

  // Sculpted Athletic Torso (with cel shading, lapel/armor/checkered haori!)
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(p.torsoLean);
  ctx.fillStyle = primary;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-12.5 * bulk, -23.5);
  ctx.quadraticCurveTo(0, -26.5, 12.5 * bulk, -23.5);
  ctx.lineTo(9.2 * bulk, 1);
  ctx.quadraticCurveTo(0, 4, -9.2 * bulk, 1);
  ctx.closePath();
  ctx.fill();

  // Cel shadow across back half of torso + key rim on chest
  ctx.save();
  ctx.clip();
  ctx.fillStyle = shadowOverlay;
  ctx.fillRect(-15 * bulk, -28, 12 * bulk, 34);

  // Authentic anime torso outfit details
  if (def.accessory === 'checkered' && !isHitFlash) {
    ctx.fillStyle = '#141418';
    for (let rx = -2; rx < 3; rx++) {
      for (let ry = 0; ry < 4; ry++) {
        if ((rx + ry) % 2 === 0) ctx.fillRect(rx * 5.8 - 1, -24 + ry * 6.5, 5.8, 6.5);
      }
    }
  } else if (def.accessory === 'armor' && !isHitFlash) {
    // Vegeta sculpted white-and-gold Saiyan chest plate!
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-11 * bulk, -22, 22 * bulk, 17);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-11 * bulk, -22, 8 * bulk, 17);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-10 * bulk, -11);
    ctx.lineTo(10 * bulk, -11);
    ctx.moveTo(0, -22);
    ctx.lineTo(0, -5);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-12.5 * bulk, -24, 5.5, 18);
    ctx.fillRect(12.5 * bulk - 5.5, -24, 5.5, 18);
  } else if (def.id === 'luffy' && !isHitFlash) {
    // Luffy open red vest revealing chest + iconic X scar!
    ctx.fillStyle = skin;
    ctx.fillRect(-4.2, -24, 8.4, 24);
    ctx.strokeStyle = '#9f1239';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.5, -16);
    ctx.lineTo(2.5, -11);
    ctx.moveTo(2.5, -16);
    ctx.lineTo(-2.5, -11);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-10 * bulk, -4, 20 * bulk, 6);
  } else if (def.id === 'goku' && !isHitFlash) {
    // Goku navy undershirt V-neck + blue obi sash
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(-5, -25);
    ctx.lineTo(5, -25);
    ctx.lineTo(0, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-10 * bulk, -5, 20 * bulk, 6);
  } else {
    // Crisp center gi lapel / jacket seam + obi belt
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-2.5, -24);
    ctx.lineTo(2.5, -2);
    ctx.stroke();
    ctx.fillStyle = secondary;
    ctx.fillRect(-10 * bulk, -4, 20 * bulk, 5.5);
  }

  // Soft chest highlight rim
  ctx.strokeStyle = rimLight;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10.8 * bulk, -22);
  ctx.lineTo(7.8 * bulk, 0);
  ctx.stroke();
  ctx.restore();

  ctx.stroke();

  // Belt knot / collar / neck scarf rim
  ctx.fillStyle = isHitFlash ? '#ffffff' : scarfColor;
  ctx.beginPath();
  ctx.roundRect(-10.5 * bulk, -27.5, 21 * bulk, 6.5, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Front Leg & Boot (foreground!)
  drawTaperedLimb(ctx, hipX + 3.5, hipY, fKneeX, fKneeY, 6.4 * bulk, 5.1 * bulk, secondary, shadowOverlay, rimLight, ink);
  drawTaperedLimb(ctx, fKneeX, fKneeY, fFootX, fFootY - 3, 5.0 * bulk, 3.9 * bulk, def.id === 'luffy' ? skin : secondary, shadowOverlay, rimLight, ink);
  drawBoot(ctx, fFootX, fFootY - 3.5, -p.frontShin * 0.25, bootColor, accent, ink);

  // --- Sculpted Anime Head, Face, Hair & Accessories ---
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(p.torsoLean * 0.45 + p.headTilt);

  // Neck cylinder
  ctx.fillStyle = skin;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.fillRect(-4, 5, 8, 9);
  ctx.strokeRect(-4, 5, 8, 9);

  // Sculpted 3/4 Anime Jaw & Head Contour
  const hr = 11.8 * (def.build === 'heavy' ? 1.04 : 1);
  ctx.fillStyle = skin;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.arc(0, -1, hr, Math.PI * 0.72, Math.PI * 2.15);
  ctx.quadraticCurveTo(hr + 1, 5, 7, 10.5);
  ctx.quadraticCurveTo(2.5, 13.2, -3, 10.5);
  ctx.quadraticCurveTo(-hr + 1, 7, -hr + 1.5, 1);
  ctx.closePath();
  ctx.fill();

  // Cel jaw shadow
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(130, 82, 68, 0.2)';
  ctx.fillRect(-hr - 2, -hr, 10, hr * 2.4);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.arc(hr * 0.55, -2, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.stroke();

  // Ear silhouette
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(-6.5, 2, 2.8, 4.2, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive anime eyes & brows
  drawSculptedFace(ctx, def, f, hr, ink, isHitFlash, isAwakened, time);

  // Multi-layered shaded anime hair (+ angel-ring highlight!)
  drawSculptedHair(ctx, def, hr, hair, rimLight, ink, isBaryon, isAwakened, isHitFlash);

  ctx.restore();

  // --- Front Arm, Weapon & Haki Fist ---
  const isLuffyGiantFist =
    def.id === 'luffy' && f.attack && f.attack.phase === 'active' && f.attack.moveId === 'ssig';
  const fArmColor = isLuffyGiantFist ? '#18181b' : def.id === 'vegeta' ? '#f8fafc' : primary;
  const fFistColor = isLuffyGiantFist ? '#18181b' : def.id === 'vegeta' ? '#f8fafc' : skin;

  drawTaperedLimb(ctx, fShX, fShY, fElbowX, fElbowY, 5.2 * bulk, 4.2 * bulk, primary, shadowOverlay, rimLight, ink);
  drawTaperedLimb(ctx, fElbowX, fElbowY, fHandX, fHandY, 4.1 * bulk, isLuffyGiantFist ? 6.5 : 3.4 * bulk, fArmColor, shadowOverlay, rimLight, ink);

  // Draw katana blade during sword swings or poised stance for Zoro / Tanjiro / Sasuke!
  if (
    (def.id === 'zoro' || def.id === 'tanjiro' || def.id === 'sasuke') &&
    f.attack &&
    (f.attack.phase === 'active' || f.attack.phase === 'windup')
  ) {
    ctx.save();
    ctx.translate(fHandX, fHandY);
    drawKatana(
      ctx,
      p.weaponAngle,
      '#f8fafc',
      f.attack.accentColor,
      def.id === 'tanjiro' ? '#7f1d1d' : '#1e293b',
      ink,
      def.id === 'zoro' ? 54 : 46
    );
    ctx.restore();
  }

  drawFist(
    ctx,
    fHandX,
    fHandY,
    isLuffyGiantFist ? 10.5 : 4.2,
    fFistColor,
    isLuffyGiantFist ? '#ef4444' : ink,
    def.id === 'goku' ? '#1d4ed8' : undefined
  );

  // Subtle rim energy aura on palms while charging beam / sphere sigs!
  if (f.attack && f.attack.phase === 'windup' && (f.attack.spec.style === 'beam' || f.attack.spec.style === 'sphere')) {
    const pulse = 1 + Math.sin(time * 44) * 0.2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cg = ctx.createRadialGradient(fHandX, fHandY, 2, fHandX, fHandY, 24 * pulse);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.45, f.attack.accentColor);
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(fHandX, fHandY, 24 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawSculptedFace(
  ctx: CanvasRenderingContext2D,
  def: CharacterFormDefinition,
  f: FighterState,
  hr: number,
  ink: string,
  isHitFlash: boolean,
  isAwakened: boolean,
  time: number
): void {
  // Gojo sleek blindfold with glowing Six Eyes sheen during skills/flight!
  if (def.accessory === 'blindfold' && !isHitFlash) {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-hr + 2, -5.5, hr * 2, 7.8, 2);
    ctx.fill();
    ctx.stroke();

    // Subtle fabric highlight + icy blue Six Eyes shimmer!
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(-hr + 4, -4.5, hr * 1.4, 2);
    const glow = f.attack || f.flying || f.ultimateMeter >= 100;
    if (glow) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(56, 189, 248, ${0.55 + Math.sin(time * 18) * 0.25})`;
      ctx.beginPath();
      ctx.ellipse(5.5, -1.6, 5.2, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  // Expressive anime eyes (eyelash arc, gradient iris, dual catchlights!)
  if (f.hitstunTimer > 0) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(2, -3.5);
    ctx.lineTo(8.5, 2);
    ctx.moveTo(8.5, -3.5);
    ctx.lineTo(2, 2);
    ctx.stroke();
  } else if (f.blinkTimer > 0) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1.5, 0);
    ctx.lineTo(9.2, 0.5);
    ctx.stroke();
  } else {
    // Eye sclera
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(1.5, -3);
    ctx.quadraticCurveTo(6.2, -4.6, 10, -2.5);
    ctx.lineTo(9.2, 2.5);
    ctx.quadraticCurveTo(5.2, 3.6, 2, 2.2);
    ctx.closePath();
    ctx.fill();

    // Iris + pupil + glowing catchlight
    const eyeCol = isAwakened ? '#f43f5e' : def.palette.eyeColor;
    ctx.fillStyle = eyeCol;
    ctx.beginPath();
    ctx.ellipse(6.5, -0.2, 2.8, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(7.1, 0, 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(5.6, -1.5, 1.0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dark upper eyelash & angled angry/focused brow
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(1, -2.8);
    ctx.quadraticCurveTo(6, -5, 10.6, -2.5);
    ctx.stroke();
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(0.8, -5.6);
    ctx.lineTo(10.5, f.attack || isAwakened ? -3.2 : -4.8);
    ctx.stroke();
  }

  // Subtle nose bridge line & expressive mouth
  ctx.strokeStyle = 'rgba(20,24,38,0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(10.8, 1);
  ctx.lineTo(11.6, 3.2);
  ctx.stroke();

  if (f.attack && f.attack.phase === 'active') {
    ctx.fillStyle = '#7f1d1d';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(6.5, 7, 3.4, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4.5, 6.8);
    ctx.lineTo(8.5, 6.2);
    ctx.stroke();
  }

  // Character-authentic facial details
  if (!isHitFlash) {
    if (def.accessory === 'markings') {
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(1, 4.5);
      ctx.lineTo(8.5, 5.5);
      ctx.moveTo(-4, -3);
      ctx.lineTo(-8, 1);
      ctx.stroke();
    } else if (def.id === 'naruto') {
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.1;
      for (let w = 0; w < 3; w++) {
        ctx.beginPath();
        ctx.moveTo(1.5, 2.8 + w * 1.9);
        ctx.lineTo(5.8, 2.4 + w * 1.9);
        ctx.stroke();
      }
    } else if (def.accessory === 'bamboo') {
      if (isAwakened) {
        // Awakened Nezuko fierce fang grin!
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(4.5, 6);
        ctx.lineTo(6.2, 9);
        ctx.lineTo(7.9, 6);
        ctx.fill();
      } else {
        ctx.fillStyle = '#65a30d';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(1, 4.8, 11.5, 5.4, 2.2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#be123c';
        ctx.fillRect(-5, 6.5, 7, 1.8);
      }
    }
  }
}

function drawSculptedHair(
  ctx: CanvasRenderingContext2D,
  def: CharacterFormDefinition,
  hr: number,
  hair: string,
  rimLight: string,
  ink: string,
  isBaryon: boolean,
  isAwakened: boolean,
  isHitFlash: boolean
): void {
  ctx.save();
  ctx.fillStyle = hair;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';

  if (def.accessory === 'strawhat') {
    // Dark tousled bangs under straw hat
    ctx.beginPath();
    ctx.arc(0, -2, hr + 0.5, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(6, -1);
    ctx.lineTo(1, -6);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted Straw Hat with golden gradient & red ribbon!
    const hg = ctx.createLinearGradient(-hr - 10, -14, hr + 10, -6);
    hg.addColorStop(0, '#ca8a04');
    hg.addColorStop(0.5, '#facc15');
    hg.addColorStop(1, '#fef08a');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(0, -8.5, hr + 10.5, 4.8, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -9, hr - 1.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-hr + 2, -12.5, hr * 2 - 4, 4);
    ctx.restore();
    return;
  }

  if (def.accessory === 'bamboo') {
    // Nezuko flowing long dark hair with fiery orange tips!
    ctx.beginPath();
    ctx.moveTo(-hr - 4, 24);
    ctx.quadraticCurveTo(-hr - 7, 2, -hr - 3, -8);
    ctx.arc(0, -3, hr + 2, Math.PI * 0.95, Math.PI * 2.08);
    ctx.lineTo(hr + 1, 2);
    ctx.lineTo(4, -7);
    ctx.lineTo(-2, -1);
    ctx.lineTo(-6, 21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!isHitFlash) {
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-hr - 4, 15, 7, 8);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(-9, -hr - 3, 6.5, 4.5);
    }
    if (isAwakened && !isHitFlash) {
      ctx.fillStyle = '#f43f5e';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(4, -8);
      ctx.lineTo(13, -24);
      ctx.lineTo(8, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (def.accessory === 'armor') {
    // Vegeta tall swept flame hair!
    ctx.beginPath();
    ctx.moveTo(-hr - 2, 4);
    ctx.quadraticCurveTo(-hr - 6, -12, -hr - 2, -20);
    ctx.lineTo(-3, -hr - 20);
    ctx.lineTo(3, -hr - 13);
    ctx.lineTo(9, -hr - 16);
    ctx.lineTo(hr + 3, -8);
    ctx.lineTo(5, -5);
    ctx.lineTo(-2, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Multi-layered iconic spiky anime silhouette (Gojo, Sukuna, Naruto, Sasuke, Zoro, Goku, Tanjiro)
    const dramatic = def.id === 'gojo' || def.id === 'goku' || def.id === 'sasuke';
    const tip = dramatic ? -18 : -13;
    ctx.beginPath();
    ctx.moveTo(-hr - 1, 5);
    ctx.lineTo(-hr - 12, -3);
    ctx.lineTo(-hr - 4, -9);
    ctx.lineTo(-hr - 9, -15);
    ctx.lineTo(-5, -hr + tip);
    ctx.lineTo(0, -hr - 4);
    ctx.lineTo(7, -hr + tip + 4);
    ctx.lineTo(12, -hr - 2);
    ctx.lineTo(hr + 8, -7);
    ctx.lineTo(6, -3);
    ctx.lineTo(1, 1);
    ctx.lineTo(-3, -4);
    ctx.lineTo(-8, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Anime angel-ring hair specular highlight arc!
  if (!isHitFlash) {
    ctx.strokeStyle = rimLight;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-1, -6, hr * 0.72, -Math.PI * 0.78, -Math.PI * 0.25);
    ctx.stroke();
  }

  // Naruto Konoha headband
  if (def.accessory === 'headband' && !isHitFlash) {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(-hr, -9.5, hr * 2, 5);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0.5, -9.5, 9.5, 5);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(0.5, -9.5, 9.5, 5);
  }

  // Baryon Mode glowing fox ears!
  if (isBaryon && !isHitFlash) {
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    for (const ex of [-8, 3]) {
      ctx.beginPath();
      ctx.moveTo(ex - 4, -hr + 1);
      ctx.lineTo(ex + 1, -hr - 15);
      ctx.lineTo(ex + 5.5, -hr + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}
