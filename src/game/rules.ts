import type {
  CharacterFormDefinition,
  DamageTier,
  FighterState,
  MoveId,
  PassiveId,
  PlatformDef,
  Rect,
  StageDefinition,
} from './types';
import { PHYSICS } from './types';

/** Maps Brawlhalla damage percentage to its color tier. */
export function getDamageTier(damage: number): DamageTier {
  if (damage < 45) return 'white';
  if (damage < 85) return 'yellow';
  if (damage < 130) return 'orange';
  if (damage < 185) return 'red';
  return 'darkred';
}

export function getDamageTierColor(tier: DamageTier): string {
  switch (tier) {
    case 'white':
      return '#f8fafc';
    case 'yellow':
      return '#ffd93d';
    case 'orange':
      return '#ff8a2b';
    case 'red':
      return '#ef3f3f';
    case 'darkred':
      return '#9f1239';
  }
}

export function getMaxMoveSpeed(def: CharacterFormDefinition): number {
  return 250 + def.stats.speed * 15;
}

export function getDexSpeedScale(def: CharacterFormDefinition): number {
  return 0.78 + def.stats.dexterity * 0.015;
}

export function getDefenseMultiplier(def: CharacterFormDefinition): number {
  return 1.18 - def.stats.defense * 0.032;
}

export function getAttackMultiplier(def: CharacterFormDefinition): number {
  return 0.82 + def.stats.attack * 0.038;
}

/** Bonus damage multiplier for chaining consecutive combo hits (up to +35%). */
export function getComboDamageMultiplier(comboCount: number): number {
  if (comboCount <= 1) return 1;
  return Math.min(1.35, 1 + (comboCount - 1) * 0.06);
}

/** Nonlinear Brawlhalla-style knockback calculation. */
export function calculateKnockback(params: {
  targetDamage: number;
  baseKnockback: number;
  knockbackGrowth: number;
  attackerDef: CharacterFormDefinition;
  defenderDef: CharacterFormDefinition;
}): number {
  const { targetDamage, baseKnockback, knockbackGrowth, attackerDef, defenderDef } = params;
  const clampedDamage = Math.max(0, targetDamage);
  const atkFactor = 0.9 + attackerDef.stats.attack * 0.018;
  const defFactor = 1.12 - defenderDef.stats.defense * 0.018;
  const scaledDamage = clampedDamage * 1.0 + Math.pow(clampedDamage, 1.13) * 0.32;
  return (baseKnockback * 0.82 + scaledDamage * knockbackGrowth * 0.46) * atkFactor * defFactor;
}

export function calculateLaunchVelocity(
  knockback: number,
  angleDeg: number,
  facing: 1 | -1
): { vx: number; vy: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    vx: Math.cos(rad) * knockback * facing,
    vy: Math.sin(rad) * knockback,
  };
}

export function calculateHitstun(hitstunBase: number, knockback: number): number {
  return Math.min(0.95, hitstunBase + knockback * 0.00024);
}

export function getAttackHitbox(fighter: FighterState): Rect | null {
  if (!fighter.attack || fighter.attack.phase !== 'active') return null;
  const { spec, facing } = fighter.attack;
  const cx = fighter.x + spec.hitOffsetX * facing;
  const cy = fighter.y + spec.hitOffsetY;
  return {
    x: cx - spec.hitRadiusX,
    y: cy - spec.hitRadiusY,
    w: spec.hitRadiusX * 2,
    h: spec.hitRadiusY * 2,
  };
}

export function getFighterHurtbox(fighter: FighterState): Rect {
  return {
    x: fighter.x - fighter.w * 0.5,
    y: fighter.y - fighter.h,
    w: fighter.w,
    h: fighter.h,
  };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function checkBlastZone(
  x: number,
  y: number,
  stage: StageDefinition
): 'left' | 'right' | 'top' | 'bottom' | null {
  if (x < stage.blastZone.left) return 'left';
  if (x > stage.blastZone.right) return 'right';
  if (y < stage.blastZone.top) return 'top';
  if (y > stage.blastZone.bottom) return 'bottom';
  return null;
}

export function getPlatformRectAtTime(plat: PlatformDef, time: number): Rect {
  const ox = plat.moveAmpX ? Math.sin(time * (plat.moveSpeed ?? 1)) * plat.moveAmpX : 0;
  const oy = plat.moveAmpY ? Math.cos(time * (plat.moveSpeed ?? 1)) * plat.moveAmpY : 0;
  const cx = plat.x + ox;
  const top = plat.y + oy;
  return {
    x: cx - plat.w * 0.5,
    y: top,
    w: plat.w,
    h: plat.h,
  };
}

export function evaluateWinner(
  stocks: [number, number],
  damages: [number, number],
  timeExpired: boolean
): 0 | 1 | -1 {
  if (stocks[0] <= 0 && stocks[1] <= 0) return -1;
  if (stocks[0] <= 0) return 1;
  if (stocks[1] <= 0) return 0;
  if (timeExpired) {
    if (stocks[0] !== stocks[1]) return stocks[0] > stocks[1] ? 0 : 1;
    if (damages[0] !== damages[1]) return damages[0] < damages[1] ? 0 : 1;
    return -1;
  }
  return -1;
}

/**
 * Resolves which signature move triggers with streamlined, low-skill-cap controls:
 * - Grounded / Gravity Cancel: K = Nsig, ←/→K = Ssig, ↓K = Dsig
 * - Aerial: K or ←/→K = Asig, ↑K = Recovery, ↓K = Ground Pound
 * (Light attacks have been removed so every attack feels impactful and combo-ready!)
 */
export function resolveMoveId(params: {
  grounded: boolean;
  isGravityCancel: boolean;
  isHeavy: boolean;
  holdingSide: boolean;
  holdingDown: boolean;
  holdingUp?: boolean;
}): MoveId {
  const { grounded, isGravityCancel, holdingSide, holdingDown, holdingUp } = params;
  const useGroundedKit = grounded || isGravityCancel;
  if (useGroundedKit) {
    if (holdingDown) return 'dsig';
    if (holdingSide) return 'ssig';
    return 'nsig';
  }
  if (holdingDown) return 'gp';
  if (holdingUp && !holdingSide) return 'recovery';
  return 'asig';
}

/** Toggles character form index between 0 and 1 (anime duo partner swap). */
export function toggleFormIndex(current: 0 | 1): 0 | 1 {
  return current === 0 ? 1 : 0;
}

/** Clamps and increments a fighter's Ultimate gauge (0 to PHYSICS.ultimateMax). */
export function gainUltimateMeter(current: number, amount: number): number {
  return Math.max(0, Math.min(PHYSICS.ultimateMax, current + amount));
}

/** Damage bonus for character passives (Vegeta's Ultra Ego scales power as he takes damage). */
export function getPassiveDamageMultiplier(passive: PassiveId, selfDamage: number): number {
  if (passive === 'egoPower') {
    return 1 + Math.min(0.32, Math.max(0, selfDamage) * 0.0022);
  }
  return 1;
}

/** Knockback resistance for character passives (Luffy's Gum-Gum rubber softens early hits). */
export function getPassiveKnockbackScale(passive: PassiveId, selfDamage: number): number {
  if (passive === 'bounce' && selfDamage < 75) {
    return 0.84;
  }
  return 1;
}

/** Applies a wall touch and returns updated wall slip warning/lock state. */
export function stepWallSlip(wallTouches: number): {
  warning: number;
  locked: boolean;
} {
  if (wallTouches < 3) return { warning: 0, locked: false };
  if (wallTouches >= PHYSICS.maxWallTouches) return { warning: 1, locked: true };
  return {
    warning: (wallTouches - 2) / (PHYSICS.maxWallTouches - 2),
    locked: false,
  };
}

export function isOffstage(x: number, stage: StageDefinition, time: number): boolean {
  const main = stage.platforms[0];
  const rect = getPlatformRectAtTime(main, time);
  return x < rect.x - 10 || x > rect.x + rect.w + 10;
}

export function getSafeReturnX(x: number, stage: StageDefinition, time: number): number {
  const main = stage.platforms[0];
  const rect = getPlatformRectAtTime(main, time);
  const margin = 65;
  if (x < rect.x + margin) return rect.x + margin;
  if (x > rect.x + rect.w - margin) return rect.x + rect.w - margin;
  return x;
}
