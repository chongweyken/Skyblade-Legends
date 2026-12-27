export type GameScreen = 'title' | 'select' | 'playing' | 'paused' | 'gameover';

export type GameMode = '1p' | '2p' | 'training';

export type AIDifficulty = 'rookie' | 'rival' | 'champion';

export type AnimeId = 'jjk' | 'naruto' | 'onepiece' | 'dragonball' | 'demonslayer';

export type FormId =
  | 'gojo'
  | 'sukuna'
  | 'naruto'
  | 'sasuke'
  | 'luffy'
  | 'zoro'
  | 'goku'
  | 'vegeta'
  | 'tanjiro'
  | 'nezuko';

export type StageId = 'torii' | 'shrine' | 'rooftop';

export type MoveId =
  | 'nlight'
  | 'slight'
  | 'dlight'
  | 'nair'
  | 'sair'
  | 'dair'
  | 'nsig'
  | 'ssig'
  | 'dsig'
  | 'asig'
  | 'recovery'
  | 'gp';

export type DamageTier = 'white' | 'yellow' | 'orange' | 'red' | 'darkred';

export type AttackPhase = 'none' | 'windup' | 'active' | 'recovery';

export type AttackVfxStyle =
  | 'beam'
  | 'sphere'
  | 'slashes'
  | 'flames'
  | 'lightning'
  | 'water'
  | 'barrage'
  | 'slash'
  | 'lunge'
  | 'slam'
  | 'burst'
  | 'upper'
  | 'pillar'
  | 'spin'
  | 'punch';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FighterStats {
  attack: number; // 1-10
  speed: number; // 1-10
  defense: number; // 1-10
  dexterity: number; // 1-10
}

export type PassiveId =
  | 'float'
  | 'lifesteal'
  | 'cloneSpeed'
  | 'blink'
  | 'bounce'
  | 'armoredSig'
  | 'flight'
  | 'egoPower'
  | 'waterFlow'
  | 'regen';

export type SigEffect =
  | 'normal'
  | 'pull'
  | 'teleport'
  | 'multihit'
  | 'beam'
  | 'slam'
  | 'dash'
  | 'counter';

export type UltimateKind =
  | 'unlimited_void'
  | 'malevolent_shrine'
  | 'baryon_mode'
  | 'susanoo_arrow'
  | 'bajrang_gun'
  | 'dragon_damnation'
  | 'ui_kamehameha'
  | 'hakai_supernova'
  | 'sun_thirteenth'
  | 'blood_burst';

export type UltimateType = 'domain' | 'aimed' | 'transform';

export interface UltimateSpec {
  name: string;
  subtitle: string;
  kind: UltimateKind;
  type: UltimateType;
  primaryColor: string;
  secondaryColor: string;
  damage: number;
  baseKnockback: number;
  knockbackGrowth: number;
  duration: number;
  cutInDuration: number;
  tickCount: number;
  aimDuration?: number;
  transformDuration?: number;
  transformedSkills?: {
    nsig: string;
    ssig: string;
    dsig: string;
    asig: string;
  };
}

export interface SignatureSpec {
  name: string;
  windup: number;
  active: number;
  recovery: number;
  damage: number;
  baseKnockback: number;
  knockbackGrowth: number;
  angleDeg: number; // relative to facing right; mirrored when facing left
  hitOffsetX: number;
  hitOffsetY: number;
  hitRadiusX: number;
  hitRadiusY: number;
  selfVelX: number;
  selfVelY: number;
  style: AttackVfxStyle;
  accentColor: string;
  secondaryColor?: string;
  projectileSpeed?: number;
  projectileRadius?: number;
  projectileKind?: 'orb' | 'arrow' | 'slash' | 'fireball' | 'shuriken' | 'bolt';
  isStarter?: boolean; // can combo-cancel cleanly into another skill on hit
  sigEffect?: SigEffect;
  multiHitCount?: number;
  hasArmor?: boolean;
  energyCost?: number;
  pose?: 'float' | 'point' | 'charge' | 'slash' | 'stretch' | 'kick' | 'slam' | 'rush' | 'crossed';
}

export interface CharacterFormDefinition {
  id: FormId;
  animeId: AnimeId;
  name: string;
  title: string;
  side: 'left' | 'right'; // half of the split duo portrait image
  stats: FighterStats;
  palette: {
    primary: string;
    secondary: string;
    hair: string;
    accent: string;
    secondaryAccent: string;
    skin: string;
    scarf: string;
    aura: string;
    eyeColor: string;
  };
  accessory:
    | 'blindfold'
    | 'markings'
    | 'headband'
    | 'sharingan'
    | 'strawhat'
    | 'threeswords'
    | 'saiyan'
    | 'armor'
    | 'checkered'
    | 'bamboo';
  build: 'agile' | 'medium' | 'heavy';
  passive: PassiveId;
  passiveName: string;
  passiveDesc: string;
  comboRoute: string;
  ultimate: UltimateSpec;
  signatures: Record<'nsig' | 'ssig' | 'dsig' | 'asig', SignatureSpec>;
}

export interface AnimeDuoDefinition {
  id: AnimeId;
  animeTitle: string;
  duoLabel: string;
  duoPortraitUrl: string;
  forms: [FormId, FormId];
  accentColor: string;
}

export interface MoveDefinition {
  id: MoveId;
  windup: number;
  active: number;
  recovery: number;
  damage: number;
  baseKnockback: number;
  knockbackGrowth: number;
  angleDeg: number;
  hitOffsetX: number;
  hitOffsetY: number;
  hitRadiusX: number;
  hitRadiusY: number;
  selfVelX?: number;
  selfVelY?: number;
  hitstunBase: number;
  style: AttackVfxStyle;
  accentColor: string;
  secondaryColor?: string;
  isHeavy: boolean;
  isRecovery?: boolean;
  isGroundPound?: boolean;
  isStarter?: boolean;
  projectileSpeed?: number;
  projectileRadius?: number;
  projectileKind?: 'orb' | 'arrow' | 'slash' | 'fireball' | 'shuriken' | 'bolt';
  sigEffect?: SigEffect;
  multiHitCount?: number;
  hasArmor?: boolean;
  energyCost?: number;
  pose?: SignatureSpec['pose'];
}

export interface PlatformDef {
  id: string;
  x: number; // center x
  y: number; // top surface y
  w: number;
  h: number;
  solid: boolean; // true = main island with walls & underside, false = soft pass-through
  moveAmpX?: number;
  moveAmpY?: number;
  moveSpeed?: number;
}

export interface StageDefinition {
  id: StageId;
  name: string;
  subtitle: string;
  backgroundUrl: string | null;
  skyTop: string;
  skyBottom: string;
  accentColor: string;
  platforms: PlatformDef[];
  blastZone: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
  spawns: [Vec2, Vec2];
  orbDropXRange: [number, number];
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  lightPressed: boolean;
  heavyPressed: boolean;
  dodgePressed: boolean;
  swapPressed: boolean;
  ultimatePressed: boolean;
}

export interface ActiveUltimate {
  casterSlot: 0 | 1;
  animeId: AnimeId;
  formId: FormId;
  spec: UltimateSpec;
  timer: number;
  inCutIn: boolean;
  inAimPhase: boolean;
  aimAngle: number;
  aimX: number;
  aimY: number;
  fired: boolean;
  hasHitTarget: boolean;
  ticksDone: number;
  finished: boolean;
  facing: 1 | -1;
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
}

export interface ActiveAttack {
  moveId: MoveId;
  formId: FormId;
  spec: MoveDefinition;
  timer: number;
  phase: AttackPhase;
  hasHitIds: Set<number>;
  hitConnected: boolean;
  isGravityCancel: boolean;
  isExhaustedRecovery: boolean;
  facing: 1 | -1;
  accentColor: string;
  secondaryColor?: string;
  sigName?: string;
  comboCancelReady: boolean;
  firedProjectile: boolean;
  multiHitsDone: number;
  didTeleport: boolean;
  sigEffect: SigEffect;
}

export interface ScarfNode {
  x: number;
  y: number;
  px: number;
  py: number;
}

export interface FighterState {
  slot: 0 | 1;
  animeId: AnimeId;
  formIndex: 0 | 1;
  formId: FormId;
  isAI: boolean;
  aiDifficulty: AIDifficulty;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  w: number;
  h: number;
  grounded: boolean;
  onPlatformId: string | null;
  wallDir: -1 | 0 | 1;
  wallTouches: number;
  wallSlipWarning: number;
  wallSlipLocked: boolean;
  coyoteTimer: number;
  dropThroughTimer: number;
  airOptionsLeft: number;
  jumpsUsed: number;
  fastFalling: boolean;

  // Combat state
  damage: number;
  stocks: number;
  maxStocks: number;
  hitstunTimer: number;
  hitFlashTimer: number;
  invulnTimer: number;
  respawnTimer: number;
  attack: ActiveAttack | null;

  // Form swap & aura transformation state
  swapCooldown: number;
  swapFlashTimer: number;
  swapsPerformed: number;

  // Ultimate meter, regenerating Energy, active transformation form & unique passive flags
  ultimateMeter: number; // 0-100
  energy: number; // 0-100
  transformTimer: number;
  transformMaxTimer: number;
  transformKind: 'baryon' | 'awakened_demon' | null;
  flying: boolean;
  armorActive: boolean;

  // Combo tracking
  comboCount: number;
  comboTimer: number;
  maxCombo: number;
  comboHintText: string;

  // Dodge / Dash / GC / Chase Dodge
  dodgeTimer: number;
  dodgeCooldown: number;
  dodgeDirX: number;
  dodgeDirY: number;
  dashTimer: number;
  isSpotDodge: boolean;
  gcWindowTimer: number;
  chaseDodgesLeft: number;
  chaseDodgeWindow: number;

  // Input buffer
  jumpBuffer: number;
  lightBuffer: number;
  heavyBuffer: number;
  dodgeBuffer: number;
  swapBuffer: number;
  ultimateBuffer: number;

  // Rich animation state
  scaleX: number;
  scaleY: number;
  runCycle: number;
  idlePhase: number;
  blinkTimer: number;
  scarf: ScarfNode[];
  afterimages: Array<{ x: number; y: number; facing: 1 | -1; alpha: number; color: string }>;

  // Stats for results screen
  damageDealt: number;
  kosScored: number;
  hitsLanded: number;
  sigHitsLanded: number;
}

export interface SwapOrb {
  id: number;
  x: number;
  y: number;
  vy: number;
  landed: boolean;
  bobPhase: number;
  life: number;
}

export interface Projectile {
  id: number;
  ownerSlot: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  baseKnockback: number;
  knockbackGrowth: number;
  angleDeg: number;
  life: number;
  color: string;
  secondaryColor: string;
  kind: 'orb' | 'arrow' | 'slash' | 'fireball' | 'shuriken' | 'bolt';
  rot: number;
}

export interface KoEffect {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface Callout {
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface HudFighterSnapshot {
  slot: 0 | 1;
  animeId: AnimeId;
  animeTitle: string;
  formId: FormId;
  formIndex: 0 | 1;
  name: string;
  partnerName: string;
  duoPortraitUrl: string;
  portraitSide: 'left' | 'right';
  isAI: boolean;
  damage: number;
  damageTier: DamageTier;
  stocks: number;
  maxStocks: number;
  dodgeReadyPct: number;
  swapReadyPct: number;
  ultimatePct: number;
  energy: number;
  energyPct: number;
  ultimateName: string;
  ultimateType: UltimateType;
  transformPct: number;
  transformLabel: string | null;
  passiveName: string;
  comboRoute: string;
  airOptionsLeft: number;
  wallSlipLocked: boolean;
  comboCount: number;
  maxCombo: number;
  damageDealt: number;
  kosScored: number;
  sigHitsLanded: number;
  swapsPerformed: number;
  accentColor: string;
  skills: {
    nsig: string;
    ssig: string;
    dsig: string;
    asig: string;
  };
  skillEnergyCosts: {
    nsig: number;
    ssig: number;
    dsig: number;
    asig: number;
  };
}

export interface HudSnapshot {
  screen: GameScreen;
  mode: GameMode;
  stageName: string;
  timeRemaining: number;
  matchElapsed: number;
  countdown: number;
  fighters: [HudFighterSnapshot, HudFighterSnapshot];
  winnerSlot: 0 | 1 | -1;
  muted: boolean;
}

export interface MatchConfig {
  mode: GameMode;
  p1Anime: AnimeId;
  p2Anime: AnimeId;
  stageId: StageId;
  aiDifficulty: AIDifficulty;
  stocks: number;
}

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

export const PHYSICS = {
  gravity: 1380,
  fastFallGravity: 2150,
  maxFallSpeed: 490,
  maxFastFallSpeed: 740,
  wallSlideSpeed: 100,
  groundAccel: 2900,
  groundFriction: 2450,
  airAccel: 1900,
  airDrag: 440,
  jumpSpeed: 615,
  airJumpSpeed: 595,
  wallJumpX: 410,
  wallJumpY: 590,
  coyoteDuration: 0.24,
  bufferDuration: 0.3,
  dodgeDuration: 0.25,
  dodgeSpeed: 540,
  dashSpeed: 475,
  dashDuration: 0.26,
  dodgeCooldownGround: 0.48,
  dodgeCooldownAir: 1.35,
  swapCooldown: 1.25,
  comboWindow: 2.8,
  gcWindow: 0.34,
  chaseDodgeWindow: 0.72,
  maxAirOptions: 5,
  maxWallTouches: 6,
  respawnDelay: 1.15,
  respawnInvuln: 2.8,
  matchDuration: 240,
  ultimateMax: 100,
  ultimateStart: 30,
  energyMax: 100,
  energyStart: 100,
  energyRegenPerSec: 20,
  energyOnHitLight: 5,
  energyOnHitSig: 8,
  flightSpeed: 295,
  flightLift: 250,
} as const;
