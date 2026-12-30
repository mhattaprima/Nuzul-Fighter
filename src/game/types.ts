export type GameScreen = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'arcade' | 'endless';

export type MatchPhase = 'intro' | 'fight' | 'ko' | 'round_end' | 'match_end';

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'extreme';

export type PlayerCharacterId = 'nuzul' | 'rifky' | 'aurel' | 'diego';

export type FighterId = 'nuzul' | 'jaki';

export type FighterState =
  | 'idle'
  | 'walk_f'
  | 'walk_b'
  | 'crouch'
  | 'jump'
  | 'dash_f'
  | 'dash_b'
  | 'block'
  | 'block_crouch'
  | 'attack'
  | 'hitstun'
  | 'blockstun'
  | 'knockdown'
  | 'wakeup'
  | 'ko'
  | 'victory';

export type ProjectileKind = 'fireball' | 'pbb_wave' | 'table_wave' | 'chi_wave' | 'shadow_wave';

export type MoveId =
  // Nuzul
  | 'jab'
  | 'cross'
  | 'upper'
  | 'front_kick'
  | 'roundhouse'
  | 'low_sweep'
  | 'air_punch'
  | 'air_kick'
  | 'garuda_upper'
  | 'dash_kick'
  | 'spin_flurry'
  | 'fireball'
  | 'super_art'
  // Rifky (Paskibra - Skill Baris-Berbaris)
  | 'rifky_jab'
  | 'rifky_cross'
  | 'rifky_upper'
  | 'rifky_kick'
  | 'rifky_roundhouse'
  | 'rifky_sweep'
  | 'rifky_air_p'
  | 'rifky_air_k'
  | 'pbb_hormat'
  | 'pbb_langkah_tegap'
  | 'pbb_hadap_serang'
  | 'pbb_komando'
  | 'pbb_formasi_garuda'
  // Aurel (Senjata Meja Lipat)
  | 'aurel_jab'
  | 'aurel_cross'
  | 'aurel_upper'
  | 'aurel_kick'
  | 'aurel_roundhouse'
  | 'aurel_sweep'
  | 'aurel_air_p'
  | 'aurel_air_k'
  | 'meja_angkat'
  | 'meja_tabrak'
  | 'meja_putar'
  | 'meja_banting_wave'
  | 'meja_amukan'
  // Diego (Pencak Silat)
  | 'diego_jab'
  | 'diego_cross'
  | 'diego_upper'
  | 'diego_kick'
  | 'diego_roundhouse'
  | 'diego_sweep'
  | 'diego_air_p'
  | 'diego_air_k'
  | 'silat_harimau'
  | 'silat_terkam'
  | 'silat_tapak'
  | 'silat_tenaga_dalam'
  | 'silat_pendekar'
  // Jaki (Shadow Monster)
  | 'shadow_jab'
  | 'shadow_claw'
  | 'shadow_kick'
  | 'shadow_sweep'
  | 'shadow_lunge'
  | 'shadow_upper'
  | 'shadow_wave'
  | 'shadow_blink'
  | 'shadow_rage';

export type HitLevel = 'mid' | 'low' | 'high' | 'overhead';

export type AttackWeight = 'light' | 'medium' | 'heavy' | 'special' | 'super';

export interface HitboxDef {
  x: number; // offset forward from fighter center (in stage px)
  y: number; // offset upward from ground (in stage px)
  w: number;
  h: number;
}

export interface MoveDef {
  id: MoveId;
  name: string;
  inputHint: string;
  pcKey: string;
  mobileKey: string;
  description: string;
  startup: number; // seconds
  active: number; // seconds
  recovery: number; // seconds
  damage: number;
  chipDamage: number;
  hitstun: number;
  blockstun: number;
  hitstop: number;
  knockbackX: number;
  knockbackY: number; // > 0 launches upward
  knockdown?: boolean;
  hitLevel: HitLevel;
  weight: AttackWeight;
  meterGain: number;
  meterCost: number;
  hitbox: HitboxDef;
  cancelInto: MoveId[];
  moveVx?: number; // burst velocity during startup/active
  moveVy?: number;
  multiHits?: number; // e.g. 3 hits spread across active window
  spawnProjectile?: ProjectileKind;
  invulnStartup?: boolean;
  teleportBehind?: boolean;
  airOnly?: boolean;
  crouchOnly?: boolean;
  isSuperFreeze?: boolean;
  isSpecial?: boolean;
}

export interface CharacterMoveSet {
  jab: MoveId;
  cross: MoveId;
  upper: MoveId;
  frontKick: MoveId;
  roundhouse: MoveId;
  lowSweep: MoveId;
  airPunch: MoveId;
  airKick: MoveId;
  specialNeutral: MoveId;
  specialForward: MoveId;
  specialDown: MoveId;
  specialBack: MoveId;
  superArt: MoveId;
}

export interface ComboRecipe {
  title: string;
  keys: string;
  mobile: string;
  note: string;
}

export interface CharacterProfile {
  id: PlayerCharacterId;
  name: string;
  title: string;
  styleTag: string;
  accentColor: string;
  superCallout: string;
  maxHp: number;
  walkSpeedMult: number;
  damageMult: number;
  guardChipMult: number;
  moves: CharacterMoveSet;
  moveList: MoveId[];
  comboRecipes: ComboRecipe[];
}

export interface Fighter {
  id: FighterId;
  character: PlayerCharacterId | 'jaki';
  x: number;
  y: number; // 0 = ground, > 0 = airborne height above ground
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  meter: number; // 0..100
  maxMeter: number;
  state: FighterState;
  stateTime: number;
  stunTime: number;
  invulnTime: number;
  flashTime: number;
  scaleX: number;
  scaleY: number;
  walkCycle: number;
  currentMove: MoveId | null;
  moveHitCount: number;
  moveDidHit: boolean;
  moveDidBlock: boolean;
  comboCount: number;
  comboTimer: number;
  comboDamage: number;
  roundsWon: number;
  dashCooldown: number;
  lastTapDir: -1 | 0 | 1;
  lastTapTimer: number;
  aiActionTimer: number;
  aiMode: 'approach' | 'space' | 'rush' | 'block' | 'retreat' | 'telegraph';
  aiTelegraphTime: number;
  aiPendingMove: MoveId | null;
  squashRecover: number;
  ghostHp: number; // trailing bar value
}

export interface Projectile {
  id: number;
  owner: FighterId;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  w: number;
  h: number;
  damage: number;
  chipDamage: number;
  hitstun: number;
  blockstun: number;
  knockbackX: number;
  knockbackY: number;
  life: number;
  active: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'smoke' | 'dust' | 'flame' | 'ring' | 'shadow';
}

export interface FloatingText {
  active: boolean;
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  subtitle: string;
  jakiHp: number;
  jakiDamageMult: number;
  jakiSpeedMult: number;
  blockChance: number;
  antiAirChance: number;
  reactionDelay: number;
  specialChance: number;
  blinkChance: number;
  meterGainMult: number;
  scoreMult: number;
  aggression: number;
  stageTint: 'day' | 'afternoon' | 'dusk' | 'crimson';
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  guard: boolean;
  punch: boolean;
  kick: boolean;
  special: boolean;
  superArt: boolean;
  dash: boolean;
}

export interface BufferedAction {
  action: 'punch' | 'kick' | 'special' | 'superArt' | 'jump' | 'dash_f' | 'dash_b' | 'fireball';
  timer: number;
}

export interface MatchStats {
  winner: FighterId;
  mode: GameMode;
  playerCharacter: PlayerCharacterId;
  difficulty: DifficultyId;
  score: number;
  bestScore: number;
  maxCombo: number;
  roundsWon: number;
  jakiRoundsWon: number;
  elapsedSeconds: number;
  jakiHpRemaining: number;
  nuzulHpRemaining: number;
  perfectRounds: number;
  specialsLanded: number;
  isNewBest: boolean;
  endlessWave: number;
  endlessDefeated: number;
  bestEndlessWave: number;
  isNewEndlessBest: boolean;
}

export interface HudSnapshot {
  screen: GameScreen;
  mode: GameMode;
  playerCharacter: PlayerCharacterId;
  phase: MatchPhase;
  roundNumber: number;
  endlessWave: number;
  endlessDefeated: number;
  timer: number;
  difficulty: DifficultyId;
  nuzulHp: number;
  nuzulMaxHp: number;
  nuzulGhostHp: number;
  nuzulMeter: number;
  nuzulRounds: number;
  nuzulCombo: number;
  nuzulComboDamage: number;
  jakiHp: number;
  jakiMaxHp: number;
  jakiGhostHp: number;
  jakiMeter: number;
  jakiRounds: number;
  jakiCombo: number;
  score: number;
  maxCombo: number;
  announcement: string;
  announcementSub: string;
  lastMoveName: string;
  jakiTelegraph: boolean;
  superFreezeActive: boolean;
  winner: FighterId | null;
}

export type GameEventType =
  | 'whoosh'
  | 'hit_light'
  | 'hit_medium'
  | 'hit_heavy'
  | 'block'
  | 'special'
  | 'fireball'
  | 'shadow_wave'
  | 'super_flash'
  | 'dash'
  | 'jump'
  | 'land'
  | 'ko'
  | 'round_start'
  | 'fight'
  | 'victory'
  | 'defeat'
  | 'blink'
  | 'telegraph';

export interface GameEvent {
  type: GameEventType;
  intensity?: number;
}

export interface GameState {
  screen: GameScreen;
  mode: GameMode;
  playerCharacter: PlayerCharacterId;
  phase: MatchPhase;
  difficulty: DifficultyId;
  roundNumber: number;
  endlessWave: number;
  endlessDefeated: number;
  roundTimer: number;
  phaseTimer: number;
  hitstop: number;
  superFreezeTimer: number;
  superFreezeOwner: FighterId | null;
  shakeTrauma: number;
  shakeX: number;
  shakeY: number;
  elapsedTime: number;
  matchElapsed: number;
  score: number;
  maxCombo: number;
  perfectRounds: number;
  specialsLanded: number;
  announcement: string;
  announcementSub: string;
  lastMoveName: string;
  lastMoveTimer: number;
  winner: FighterId | null;
  roundWinner: FighterId | null;
  nuzul: Fighter;
  jaki: Fighter;
  projectiles: Projectile[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  nextProjectileId: number;
  particleCursor: number;
  textCursor: number;
  nuzulBuffer: BufferedAction[];
  prevInput: InputState;
  events: GameEvent[];
}

export interface SaveProgress {
  bestScore: number;
  bestCombo: number;
  bestEndlessWave: number;
  bestEndlessScore: number;
  winsByDifficulty: Record<DifficultyId, number>;
}
