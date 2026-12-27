import type {
  AIDifficulty,
  FighterState,
  InputState,
  StageDefinition,
} from './types';
import { getPlatformRectAtTime, getSafeReturnX, isOffstage } from './rules';

export interface AIContext {
  self: FighterState;
  opponent: FighterState;
  stage: StageDefinition;
  time: number;
  difficulty: AIDifficulty;
  mode: 'match' | 'training' | 'attract';
  aiTimer: number;
  actionCooldown: number;
  jumpCooldown: number;
  homeX?: number;
  homeY?: number;
}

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

export interface AIStepResult {
  input: InputState;
  nextActionCooldown: number;
  nextJumpCooldown: number;
}

/**
 * Multi-policy AI controller for anime duo fighters:
 * 1. Recovery policy (priority when offstage)
 * 2. Dodge / evade incoming attacks
 * 3. Strategic form swap to chain partner skills
 * 4. Neutral, Light -> Signature combo cancel chains, and Air Side Signatures
 */
export function computeAIInput(ctx: AIContext, dt: number): AIStepResult {
  const { self, opponent, stage, time, difficulty, mode } = ctx;
  const input: InputState = { ...EMPTY_INPUT };
  let actionCooldown = Math.max(0, ctx.actionCooldown - dt);
  let jumpCooldown = Math.max(0, ctx.jumpCooldown - dt);

  if (self.respawnTimer > 0) {
    return { input, nextActionCooldown: actionCooldown, nextJumpCooldown: jumpCooldown };
  }

  // Training Dummy: wait until out of hitstun, then walk/jump/drop smoothly back to its spawn spot!
  if (mode === 'training') {
    if (self.hitstunTimer > 0 || self.attack) {
      return { input, nextActionCooldown: Math.max(actionCooldown, 0.5), nextJumpCooldown: jumpCooldown };
    }
    if (actionCooldown > 0) {
      return { input, nextActionCooldown: actionCooldown, nextJumpCooldown: jumpCooldown };
    }
    const homeX = ctx.homeX ?? stage.spawns[1].x;
    const homeY = ctx.homeY ?? stage.spawns[1].y;
    const mainRect = getPlatformRectAtTime(stage.platforms[0], time);
    const offstage = isOffstage(self.x, stage, time);
    const belowHome = self.y > Math.max(homeY, mainRect.y) + 28;
    const aboveHome = self.grounded && self.y < homeY - 24;

    if (offstage || (belowHome && !self.grounded)) {
      const safeX = getSafeReturnX(self.x, stage, time);
      if (safeX < self.x - 10) input.left = true;
      else if (safeX > self.x + 10) input.right = true;
      if ((self.y > mainRect.y - 20 || self.vy > 140) && jumpCooldown <= 0) {
        if (self.airOptionsLeft > 0 || self.wallDir !== 0) {
          input.jumpPressed = true;
          input.jumpHeld = true;
          jumpCooldown = 0.28;
        } else {
          input.heavyPressed = true;
          input.up = true;
          jumpCooldown = 0.42;
        }
      }
      return { input, nextActionCooldown: 0, nextJumpCooldown: jumpCooldown };
    }

    if (aboveHome) {
      // Drop through upper soft platforms to get back to the main spawn level
      input.down = true;
      return { input, nextActionCooldown: 0, nextJumpCooldown: jumpCooldown };
    }

    const dx = homeX - self.x;
    if (Math.abs(dx) > 14) {
      if (dx < 0) input.left = true;
      else input.right = true;
    }
    return { input, nextActionCooldown: 0, nextJumpCooldown: jumpCooldown };
  }

  const diffProfile =
    difficulty === 'rookie'
      ? { attackDelay: 0.95, sigChance: 0.18, dodgeChance: 0.05, recoverSkill: 0.58, comboChance: 0.12, swapChance: 0.004 }
      : difficulty === 'champion'
      ? { attackDelay: 0.28, sigChance: 0.42, dodgeChance: 0.38, recoverSkill: 0.92, comboChance: 0.65, swapChance: 0.018 }
      : { attackDelay: 0.55, sigChance: 0.28, dodgeChance: 0.18, recoverSkill: 0.78, comboChance: 0.35, swapChance: 0.009 };

  const mainRect = getPlatformRectAtTime(stage.platforms[0], time);
  const offstage = isOffstage(self.x, stage, time);
  const belowStage = self.y > mainRect.y + 42;

  // Policy 1: Offstage Recovery
  if (offstage || (belowStage && !self.grounded)) {
    const safeX = getSafeReturnX(self.x, stage, time);
    if (safeX < self.x - 16) input.left = true;
    if (safeX > self.x + 16) input.right = true;

    const wantsClimb = self.y > mainRect.y - 25 || self.vy > 180;
    if (wantsClimb && jumpCooldown <= 0) {
      if (self.airOptionsLeft > 0 && self.wallDir === 0 && self.y > mainRect.y + 70 && Math.random() < diffProfile.recoverSkill) {
        input.heavyPressed = true;
        input.up = true;
        jumpCooldown = 0.4;
      } else if (self.wallDir !== 0 || self.airOptionsLeft > 0) {
        input.jumpPressed = true;
        input.jumpHeld = true;
        jumpCooldown = 0.26;
      } else {
        input.heavyPressed = true;
        input.up = true;
        jumpCooldown = 0.4;
      }
    }
    return { input, nextActionCooldown: actionCooldown, nextJumpCooldown: jumpCooldown };
  }

  const dx = opponent.x - self.x;
  const dy = opponent.y - self.y;
  const dist = Math.hypot(dx, dy);

  // Policy 2: Follow-up Combo Cancel when current attack connected!
  if (self.ultimateMeter >= 100 && !self.attack && dist < 340 && opponent.respawnTimer <= 0) {
    const ultChance = mode === 'attract' ? 0.015 : difficulty === 'rookie' ? 0.004 : difficulty === 'rival' ? 0.012 : 0.024;
    if (Math.random() < ultChance) {
      input.ultimatePressed = true;
      return { input, nextActionCooldown: 0.6, nextJumpCooldown: jumpCooldown };
    }
  }

  if (self.attack && self.attack.comboCancelReady && dist < 145 && Math.random() < diffProfile.comboChance) {
    if (dx > 8) input.right = true;
    if (dx < -8) input.left = true;
    if (self.comboCount >= 2 && self.swapCooldown <= 0 && Math.random() < 0.35) {
      input.swapPressed = true;
    } else if (self.comboCount >= 1) {
      input.heavyPressed = true;
      if (dy < -40) {
        input.left = false;
        input.right = false;
      } else if (Math.random() < 0.28) {
        input.down = true;
        input.left = false;
        input.right = false;
      }
    }
    actionCooldown = diffProfile.attackDelay + 0.16;
    return { input, nextActionCooldown: actionCooldown, nextJumpCooldown: jumpCooldown };
  }

  // Policy 3: Defensive Dodge when opponent winds up nearby
  if (
    opponent.attack &&
    opponent.attack.phase === 'windup' &&
    dist < 160 &&
    self.dodgeCooldown <= 0 &&
    actionCooldown <= 0 &&
    Math.random() < diffProfile.dodgeChance * dt * 14
  ) {
    input.dodgePressed = true;
    if (dx > 0) input.left = true;
    else input.right = true;
    actionCooldown = diffProfile.attackDelay + 0.12;
    return { input, nextActionCooldown: actionCooldown, nextJumpCooldown: jumpCooldown };
  }

  // Policy 4: Aggressive neutral, Signature showcase & Tag Swap pressure
  if (opponent.respawnTimer <= 0) {
    const aggroRange = 128;

    if (dist > aggroRange * 0.72) {
      if (dx > 18) input.right = true;
      if (dx < -18) input.left = true;
    } else if (dist < 40 && actionCooldown > 0.1) {
      if (dx > 0) input.left = true;
      else input.right = true;
    }

    // Occasional dash approach
    if (
      self.grounded &&
      dist > 250 &&
      dist < 440 &&
      self.dodgeCooldown <= 0 &&
      Math.random() < (difficulty === 'rookie' ? 0.002 : difficulty === 'rival' ? 0.008 : 0.018)
    ) {
      input.dodgePressed = true;
      if (dx > 0) input.right = true;
      else input.left = true;
    }

    // Periodic dramatic character swap (especially nice in attract mode on Title!)
    if (
      self.swapCooldown <= 0 &&
      !self.attack &&
      Math.random() < (mode === 'attract' ? 0.02 : diffProfile.swapChance)
    ) {
      input.swapPressed = true;
      return { input, nextActionCooldown: 0.25, nextJumpCooldown: jumpCooldown };
    }

    // Jump to contest aerial opponent
    if (dy < -75 && jumpCooldown <= 0 && (self.grounded || self.airOptionsLeft > 1)) {
      input.jumpPressed = true;
      input.jumpHeld = true;
      jumpCooldown = 0.34;
    } else if (dy > 95 && self.grounded && self.onPlatformId && self.onPlatformId !== 'main') {
      input.down = true;
    }

    if (!self.grounded && self.vy > 140 && dy > 25 && !isOffstage(self.x, stage, time)) {
      input.down = true;
    }

    // Attack decision (Signature-only kit!)
    if (actionCooldown <= 0 && dist < aggroRange + 46 && Math.abs(dy) < 110) {
      input.heavyPressed = true;
      if (dx > 10) input.right = true;
      if (dx < -10) input.left = true;

      if (self.grounded) {
        if (Math.abs(dy) > 42 && dy < 0) {
          input.left = false;
          input.right = false;
        } else if (dist < 82 && Math.random() < 0.36) {
          input.down = true;
          input.left = false;
          input.right = false;
        }
        actionCooldown = diffProfile.attackDelay + 0.38;
      } else {
        if (dy > 55 && !isOffstage(self.x, stage, time)) {
          input.down = true;
          input.left = false;
          input.right = false;
        }
        actionCooldown = diffProfile.attackDelay + 0.34;
      }
    }

    if (mode === 'attract' && Math.random() < 0.022 && jumpCooldown <= 0 && self.grounded) {
      input.jumpPressed = true;
      input.jumpHeld = true;
      jumpCooldown = 0.42;
    }
  }

  return { input, nextActionCooldown: actionCooldown, nextJumpCooldown: jumpCooldown };
}
