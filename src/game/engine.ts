import {
  CHARACTERS,
  DIFFICULTIES,
  FIGHTER_CROUCH_H,
  FIGHTER_HURT_H,
  FIGHTER_PUSH_HALF_W,
  GRAVITY,
  JUMP_VELOCITY,
  MOVES,
  ROUND_TIME_SECONDS,
  ROUNDS_TO_WIN,
  WALL_LEFT,
  WALL_RIGHT,
  getEndlessWaveConfig,
} from './moves';
import type {
  DifficultyConfig,
  DifficultyId,
  Fighter,
  FighterId,
  FloatingText,
  GameEventType,
  GameMode,
  GameState,
  HudSnapshot,
  InputState,
  MoveDef,
  MoveId,
  Particle,
  PlayerCharacterId,
} from './types';

const MAX_PARTICLES = 128;
const MAX_FLOATING_TEXTS = 16;
const INPUT_BUFFER_DURATION = 0.14;
const WALK_SPEED_FWD = 152;
const WALK_SPEED_BACK = 122;
const DASH_SPEED = 320;
const DASH_DURATION = 0.18;
const KNOCKDOWN_DURATION = 0.85;
const WAKEUP_DURATION = 0.25;
const DOUBLE_TAP_WINDOW = 0.24;
const ENDLESS_HEAL_RATIO = 0.35;

export function createEmptyInput(): InputState {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    guard: false,
    punch: false,
    kick: false,
    special: false,
    superArt: false,
    dash: false,
  };
}

export function getActiveDifficultyConfig(state: GameState): DifficultyConfig {
  if (state.mode === 'endless') {
    return getEndlessWaveConfig(state.endlessWave);
  }
  return DIFFICULTIES[state.difficulty];
}

function createFighter(
  id: FighterId,
  diff: DifficultyConfig,
  character: PlayerCharacterId | 'jaki',
  roundsWon = 0
): Fighter {
  const maxHp = id === 'nuzul' ? CHARACTERS[character as PlayerCharacterId].maxHp : diff.jakiHp;
  return {
    id,
    character,
    x: id === 'nuzul' ? 148 : 332,
    y: 0,
    vx: 0,
    vy: 0,
    facing: id === 'nuzul' ? 1 : -1,
    hp: maxHp,
    maxHp,
    meter: id === 'nuzul' ? 20 : 0,
    maxMeter: 100,
    state: 'idle',
    stateTime: 0,
    stunTime: 0,
    invulnTime: 0,
    flashTime: 0,
    scaleX: 1,
    scaleY: 1,
    walkCycle: 0,
    currentMove: null,
    moveHitCount: 0,
    moveDidHit: false,
    moveDidBlock: false,
    comboCount: 0,
    comboTimer: 0,
    comboDamage: 0,
    roundsWon,
    dashCooldown: 0,
    lastTapDir: 0,
    lastTapTimer: 0,
    aiActionTimer: id === 'jaki' ? Math.max(0.28, diff.reactionDelay + 0.25) : diff.reactionDelay,
    aiMode: 'approach',
    aiTelegraphTime: 0,
    aiPendingMove: null,
    squashRecover: 0,
    ghostHp: maxHp,
  };
}

function createParticlePool(): Particle[] {
  const pool: Particle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      color: '#ffffff',
      life: 0,
      maxLife: 0.3,
      gravity: 0,
      kind: 'spark',
    });
  }
  return pool;
}

function createTextPool(): FloatingText[] {
  const pool: FloatingText[] = [];
  for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
    pool.push({
      active: false,
      text: '',
      x: 0,
      y: 0,
      vy: -30,
      color: '#ffd43b',
      life: 0,
      maxLife: 0.6,
      scale: 1,
    });
  }
  return pool;
}

export function createInitialGameState(
  difficulty: DifficultyId = 'normal',
  screen: GameState['screen'] = 'title',
  playerCharacter: PlayerCharacterId = 'nuzul',
  mode: GameMode = 'arcade'
): GameState {
  const diff = mode === 'endless' ? getEndlessWaveConfig(1) : DIFFICULTIES[difficulty];
  const state: GameState = {
    screen,
    mode,
    playerCharacter,
    phase: 'intro',
    difficulty,
    roundNumber: 1,
    endlessWave: 1,
    endlessDefeated: 0,
    roundTimer: ROUND_TIME_SECONDS,
    phaseTimer: screen === 'playing' ? 1.55 : 99,
    hitstop: 0,
    superFreezeTimer: 0,
    superFreezeOwner: null,
    shakeTrauma: 0,
    shakeX: 0,
    shakeY: 0,
    elapsedTime: 0,
    matchElapsed: 0,
    score: 0,
    maxCombo: 0,
    perfectRounds: 0,
    specialsLanded: 0,
    announcement: screen === 'playing' ? (mode === 'endless' ? 'GELOMBANG 1' : 'ROUND 1') : '',
    announcementSub: screen === 'playing' && mode === 'endless' ? diff.subtitle : '',
    lastMoveName: '',
    lastMoveTimer: 0,
    winner: null,
    roundWinner: null,
    nuzul: createFighter('nuzul', diff, playerCharacter, 0),
    jaki: createFighter('jaki', diff, 'jaki', 0),
    projectiles: [],
    particles: createParticlePool(),
    floatingTexts: createTextPool(),
    nextProjectileId: 1,
    particleCursor: 0,
    textCursor: 0,
    nuzulBuffer: [],
    prevInput: createEmptyInput(),
    events: [],
  };
  if (screen === 'playing') {
    emitEvent(state, 'round_start');
  }
  return state;
}

export function startNewMatch(
  state: GameState,
  difficulty: DifficultyId,
  playerCharacter?: PlayerCharacterId,
  mode?: GameMode
): void {
  state.difficulty = difficulty;
  if (playerCharacter) state.playerCharacter = playerCharacter;
  if (mode) state.mode = mode;

  const diff = state.mode === 'endless' ? getEndlessWaveConfig(1) : DIFFICULTIES[difficulty];

  state.screen = 'playing';
  state.phase = 'intro';
  state.roundNumber = 1;
  state.endlessWave = 1;
  state.endlessDefeated = 0;
  state.roundTimer = ROUND_TIME_SECONDS;
  state.phaseTimer = 1.45;
  state.hitstop = 0;
  state.superFreezeTimer = 0;
  state.superFreezeOwner = null;
  state.shakeTrauma = 0;
  state.shakeX = 0;
  state.shakeY = 0;
  state.matchElapsed = 0;
  state.score = 0;
  state.maxCombo = 0;
  state.perfectRounds = 0;
  state.specialsLanded = 0;
  state.announcement = state.mode === 'endless' ? 'GELOMBANG 1' : 'ROUND 1';
  state.announcementSub = state.mode === 'endless' ? diff.subtitle : '';
  state.lastMoveName = '';
  state.lastMoveTimer = 0;
  state.winner = null;
  state.roundWinner = null;
  state.nuzul = createFighter('nuzul', diff, state.playerCharacter, 0);
  state.jaki = createFighter('jaki', diff, 'jaki', 0);
  state.projectiles.length = 0;
  state.nuzulBuffer.length = 0;
  state.prevInput = createEmptyInput();
  state.events.length = 0;
  for (const p of state.particles) p.active = false;
  for (const t of state.floatingTexts) t.active = false;
  emitEvent(state, 'round_start');
}

function startNextRound(state: GameState): void {
  const diff = DIFFICULTIES[state.difficulty];
  const nuzulWins = state.nuzul.roundsWon;
  const jakiWins = state.jaki.roundsWon;
  const nuzulMeter = Math.min(100, state.nuzul.meter + 15);
  const jakiMeter = Math.min(100, state.jaki.meter + 15);

  state.roundNumber += 1;
  state.roundTimer = ROUND_TIME_SECONDS;
  state.phase = 'intro';
  state.phaseTimer = 1.45;
  state.hitstop = 0;
  state.superFreezeTimer = 0;
  state.superFreezeOwner = null;
  state.shakeTrauma = 0;
  state.roundWinner = null;
  state.announcement = `ROUND ${state.roundNumber}`;
  state.announcementSub = state.roundNumber === 3 ? 'BABAK PENENTU' : '';
  state.nuzul = createFighter('nuzul', diff, state.playerCharacter, nuzulWins);
  state.jaki = createFighter('jaki', diff, 'jaki', jakiWins);
  state.nuzul.meter = nuzulMeter;
  state.jaki.meter = jakiMeter;
  state.projectiles.length = 0;
  state.nuzulBuffer.length = 0;
  emitEvent(state, 'round_start');
}

function startNextEndlessWave(state: GameState): void {
  state.endlessWave += 1;
  state.roundNumber = state.endlessWave;
  const diff = getEndlessWaveConfig(state.endlessWave);

  const prevHp = state.nuzul.hp;
  const prevMaxHp = state.nuzul.maxHp;
  const healAmount = Math.round(prevMaxHp * ENDLESS_HEAL_RATIO);
  const healedHp = Math.min(prevMaxHp, Math.max(1, prevHp + healAmount));
  const preservedMeter = Math.min(100, state.nuzul.meter + 15);

  state.roundTimer = ROUND_TIME_SECONDS;
  state.phase = 'intro';
  state.phaseTimer = 1.45;
  state.hitstop = 0;
  state.superFreezeTimer = 0;
  state.superFreezeOwner = null;
  state.shakeTrauma = 0;
  state.roundWinner = null;
  state.announcement = `GELOMBANG ${state.endlessWave}`;
  state.announcementSub = diff.subtitle;

  state.nuzul = createFighter('nuzul', diff, state.playerCharacter, state.endlessDefeated);
  state.nuzul.hp = healedHp;
  state.nuzul.ghostHp = healedHp;
  state.nuzul.meter = preservedMeter;

  state.jaki = createFighter('jaki', diff, 'jaki', 0);
  state.projectiles.length = 0;
  state.nuzulBuffer.length = 0;
  emitEvent(state, 'round_start');
}

function emitEvent(state: GameState, type: GameEventType, intensity = 1): void {
  state.events.push({ type, intensity });
}

export function spawnParticle(
  state: GameState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  size: number,
  color: string,
  maxLife: number,
  gravity: number,
  kind: Particle['kind']
): void {
  const p = state.particles[state.particleCursor];
  state.particleCursor = (state.particleCursor + 1) % MAX_PARTICLES;
  p.active = true;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.size = size;
  p.color = color;
  p.life = maxLife;
  p.maxLife = maxLife;
  p.gravity = gravity;
  p.kind = kind;
}

function spawnHitBurst(
  state: GameState,
  x: number,
  y: number,
  dir: 1 | -1,
  weight: MoveDef['weight'],
  blocked: boolean
): void {
  const count = blocked ? 8 : weight === 'super' ? 24 : weight === 'special' || weight === 'heavy' ? 16 : 9;
  const palette = blocked
    ? ['#c8f2ff', '#62b8ff', '#ffffff']
    : weight === 'super' || weight === 'special'
      ? ['#ffffff', '#ffd43b', '#ff6b1a', '#d92626']
      : ['#ffffff', '#ffe066', '#ff922b'];

  for (let i = 0; i < count; i++) {
    const angle = (Math.random() - 0.5) * Math.PI * 1.4;
    const speed = (blocked ? 70 : 95) + Math.random() * (weight === 'super' ? 210 : 140);
    const color = palette[i % palette.length];
    spawnParticle(
      state,
      x,
      y,
      Math.cos(angle) * speed * dir,
      Math.sin(angle) * speed + 35,
      blocked ? 2 : weight === 'super' ? 3 : 2 + (i % 2),
      color,
      0.16 + Math.random() * 0.2,
      blocked ? 180 : 280,
      blocked ? 'ring' : 'spark'
    );
  }
}

function spawnDust(state: GameState, x: number, count = 5, dir = 0): void {
  for (let i = 0; i < count; i++) {
    spawnParticle(
      state,
      x + (Math.random() - 0.5) * 18,
      2 + Math.random() * 4,
      (Math.random() - 0.5) * 70 - dir * 45,
      25 + Math.random() * 55,
      2 + (i % 2),
      i % 2 === 0 ? '#d8c8aa' : '#b7a483',
      0.24 + Math.random() * 0.2,
      120,
      'dust'
    );
  }
}

function spawnFloatingText(
  state: GameState,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1
): void {
  const t = state.floatingTexts[state.textCursor];
  state.textCursor = (state.textCursor + 1) % MAX_FLOATING_TEXTS;
  t.active = true;
  t.text = text;
  t.x = x;
  t.y = y;
  t.vy = -38;
  t.color = color;
  t.life = 0.62;
  t.maxLife = 0.62;
  t.scale = scale;
}

function addShake(state: GameState, amount: number): void {
  state.shakeTrauma = Math.min(1, state.shakeTrauma + amount);
}

function isActionable(f: Fighter): boolean {
  return (
    f.state === 'idle' ||
    f.state === 'walk_f' ||
    f.state === 'walk_b' ||
    f.state === 'crouch' ||
    f.state === 'jump'
  );
}

function canAttack(f: Fighter): boolean {
  return isActionable(f) || f.state === 'dash_f' || f.state === 'dash_b';
}

function getMoveTiming(move: MoveDef): { activeStart: number; activeEnd: number; total: number } {
  const activeStart = move.startup;
  const activeEnd = move.startup + move.active;
  const total = activeEnd + move.recovery;
  return { activeStart, activeEnd, total };
}

function startMove(state: GameState, fighter: Fighter, moveId: MoveId): boolean {
  const move = MOVES[moveId];
  if (!move) return false;
  if (fighter.meter < move.meterCost) return false;
  if (move.airOnly && fighter.y <= 0) return false;

  fighter.meter = Math.max(0, fighter.meter - move.meterCost);
  fighter.state = 'attack';
  fighter.stateTime = 0;
  fighter.currentMove = moveId;
  fighter.moveHitCount = 0;
  fighter.moveDidHit = false;
  fighter.moveDidBlock = false;
  fighter.aiTelegraphTime = 0;
  fighter.aiPendingMove = null;

  if (move.invulnStartup) {
    fighter.invulnTime = Math.max(fighter.invulnTime, move.startup + 0.08);
  }
  if (move.isSuperFreeze) {
    state.superFreezeTimer = 0.34;
    state.superFreezeOwner = fighter.id;
    fighter.invulnTime = Math.max(fighter.invulnTime, 0.5);
    addShake(state, 0.5);
    emitEvent(state, 'super_flash', 1);
    const callout =
      fighter.id === 'nuzul'
        ? CHARACTERS[state.playerCharacter].superCallout
        : 'BAYANGAN!';
    spawnFloatingText(
      state,
      callout,
      fighter.x,
      fighter.y + 84,
      fighter.id === 'nuzul' ? CHARACTERS[state.playerCharacter].accentColor : '#ff4d4d',
      1.3
    );
  } else if (move.isSpecial) {
    emitEvent(state, move.teleportBehind ? 'blink' : 'special', 0.9);
  } else {
    emitEvent(state, 'whoosh', move.weight === 'heavy' ? 1.1 : 0.8);
  }

  if (fighter.id === 'nuzul') {
    state.lastMoveName = move.name;
    state.lastMoveTimer = 1.15;
  }

  if (move.moveVx) {
    fighter.vx = fighter.facing * move.moveVx;
  }
  if (move.moveVy && fighter.y <= 4) {
    fighter.vy = move.moveVy;
    fighter.y = Math.max(fighter.y, 1);
    fighter.scaleX = 0.84;
    fighter.scaleY = 1.18;
    spawnDust(state, fighter.x, 5, fighter.facing);
  } else if (move.weight === 'heavy' || move.weight === 'special') {
    fighter.scaleX = 1.12;
    fighter.scaleY = 0.92;
  }

  return true;
}

function getHurtbox(f: Fighter): { left: number; right: number; bottom: number; top: number } {
  const halfW = f.state === 'crouch' || f.state === 'block_crouch' ? 17 : 15;
  const h = f.state === 'crouch' || f.state === 'block_crouch' ? FIGHTER_CROUCH_H : FIGHTER_HURT_H;
  return {
    left: f.x - halfW,
    right: f.x + halfW,
    bottom: f.y,
    top: f.y + h,
  };
}

function getActiveHitbox(
  f: Fighter,
  move: MoveDef
): { left: number; right: number; bottom: number; top: number } | null {
  if (move.hitbox.w <= 0 || move.hitbox.h <= 0) return null;
  const cx = f.x + f.facing * move.hitbox.x;
  const cy = f.y + move.hitbox.y;
  return {
    left: cx - move.hitbox.w / 2,
    right: cx + move.hitbox.w / 2,
    bottom: cy - move.hitbox.h / 2,
    top: cy + move.hitbox.h / 2,
  };
}

function boxesOverlap(
  a: { left: number; right: number; bottom: number; top: number },
  b: { left: number; right: number; bottom: number; top: number }
): boolean {
  return a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom;
}

function resolveHitOnDefender(
  state: GameState,
  attacker: Fighter,
  defender: Fighter,
  damage: number,
  chipDamage: number,
  hitstun: number,
  blockstun: number,
  hitstop: number,
  knockbackX: number,
  knockbackY: number,
  knockdown: boolean,
  hitLevel: MoveDef['hitLevel'],
  weight: MoveDef['weight'],
  meterGain: number,
  isSpecial: boolean,
  hitX: number,
  hitY: number,
  defenderHoldingBack: boolean,
  defenderCrouching: boolean
): void {
  if (defender.invulnTime > 0 || defender.state === 'ko' || defender.state === 'knockdown') {
    return;
  }

  const defenderCanBlock =
    defender.y <= 0 &&
    (isActionable(defender) || defender.state === 'block' || defender.state === 'block_crouch' || defender.state === 'blockstun') &&
    defenderHoldingBack;

  let blocked = false;
  if (defenderCanBlock) {
    if (hitLevel === 'low' && !defenderCrouching) blocked = false;
    else if (hitLevel === 'overhead' && defenderCrouching) blocked = false;
    else blocked = true;
  }

  const pushDir: 1 | -1 = attacker.x <= defender.x ? 1 : -1;
  const diff = getActiveDifficultyConfig(state);
  const playerProfile = CHARACTERS[state.playerCharacter];
  const dmgScale = attacker.id === 'jaki' ? diff.jakiDamageMult : playerProfile.damageMult;

  if (blocked) {
    const chipMult = defender.id === 'nuzul' ? playerProfile.guardChipMult : 1;
    const chip = Math.max(0, Math.round(chipDamage * dmgScale * chipMult));
    defender.hp = Math.max(1, defender.hp - chip);
    defender.state = defenderCrouching ? 'block_crouch' : 'block';
    defender.stateTime = 0;
    defender.stunTime = blockstun;
    defender.vx = pushDir * knockbackX * 0.52;
    defender.flashTime = 0.04;
    attacker.meter = Math.min(attacker.maxMeter, attacker.meter + meterGain * 0.5);
    defender.meter = Math.min(defender.maxMeter, defender.meter + meterGain * 0.35);
    attacker.moveDidBlock = true;

    state.hitstop = Math.max(state.hitstop, hitstop * 0.65);
    addShake(state, 0.14);
    spawnHitBurst(state, hitX, hitY, pushDir, weight, true);
    spawnFloatingText(state, 'TANGKIS', hitX, hitY + 14, '#7fd4ff', 0.85);
    emitEvent(state, 'block', 0.8);
    return;
  }

  // Combo scaling for fair arcade pacing (min 45%)
  const comboIndex = attacker.comboCount;
  const comboScale = Math.max(0.45, 1 - comboIndex * 0.07);
  const rawDamage = Math.max(1, Math.round(damage * dmgScale * comboScale));
  defender.hp = Math.max(0, defender.hp - rawDamage);

  attacker.comboCount += 1;
  attacker.comboTimer = 1.65;
  attacker.comboDamage += rawDamage;
  attacker.moveDidHit = true;

  if (attacker.id === 'nuzul') {
    if (attacker.comboCount > state.maxCombo) {
      state.maxCombo = attacker.comboCount;
    }
    state.score += Math.round((rawDamage * 18 + attacker.comboCount * 25) * diff.scoreMult);
    if (isSpecial) state.specialsLanded += 1;
  }

  const meterMult = attacker.id === 'jaki' ? diff.meterGainMult : 1;
  attacker.meter = Math.min(attacker.maxMeter, attacker.meter + meterGain * meterMult);
  defender.meter = Math.min(defender.maxMeter, defender.meter + Math.max(3, rawDamage * 0.55));

  defender.flashTime = weight === 'super' ? 0.09 : 0.06;
  defender.currentMove = null;
  defender.aiTelegraphTime = 0;
  defender.aiPendingMove = null;
  if (defender.id === 'jaki') {
    defender.aiMode = 'approach';
    defender.aiActionTimer = Math.min(defender.aiActionTimer, diff.reactionDelay * 0.65);
  }
  defender.scaleX = 0.84;
  defender.scaleY = 1.14;

  const shouldLaunch = knockbackY > 0 || defender.y > 0;
  if (defender.hp <= 0) {
    defender.state = 'ko';
    defender.stateTime = 0;
    defender.vx = pushDir * Math.max(145, knockbackX);
    defender.vy = Math.max(195, knockbackY * 0.85);
    defender.y = Math.max(defender.y, 1);
    triggerKO(state, attacker.id);
  } else if (knockdown && (shouldLaunch || knockbackY > 0)) {
    defender.state = 'knockdown';
    defender.stateTime = 0;
    defender.stunTime = KNOCKDOWN_DURATION;
    defender.vx = pushDir * knockbackX;
    defender.vy = Math.max(160, knockbackY);
    defender.y = Math.max(defender.y, 1);
  } else if (defender.y > 0) {
    defender.state = 'hitstun';
    defender.stateTime = 0;
    defender.stunTime = Math.max(hitstun, 0.36);
    defender.vx = pushDir * Math.max(70, knockbackX * 0.65);
    defender.vy = Math.max(165, knockbackY * 0.65);
  } else {
    defender.state = 'hitstun';
    defender.stateTime = 0;
    defender.stunTime = hitstun;
    defender.vx = pushDir * knockbackX;
  }

  state.hitstop = Math.max(state.hitstop, defender.hp <= 0 ? 0.14 : hitstop);
  addShake(
    state,
    defender.hp <= 0
      ? 0.9
      : weight === 'super'
        ? 0.55
        : weight === 'special' || weight === 'heavy'
          ? 0.36
          : 0.18
  );
  spawnHitBurst(state, hitX, hitY, pushDir, weight, false);

  if (weight === 'super' || weight === 'special' || weight === 'heavy') {
    spawnFloatingText(state, `-${rawDamage}`, hitX, hitY + 18, '#ffd43b', weight === 'super' ? 1.25 : 1);
  } else {
    spawnFloatingText(state, `-${rawDamage}`, hitX, hitY + 14, '#ffffff', 0.82);
  }

  if (weight === 'super' || weight === 'special' || weight === 'heavy') {
    emitEvent(state, 'hit_heavy', weight === 'super' ? 1.3 : 1);
  } else if (weight === 'medium') {
    emitEvent(state, 'hit_medium', 1);
  } else {
    emitEvent(state, 'hit_light', 0.9);
  }
}

function triggerKO(state: GameState, winner: FighterId): void {
  if (state.phase === 'ko' || state.phase === 'round_end' || state.phase === 'match_end') return;
  state.phase = 'ko';
  state.phaseTimer = state.mode === 'endless' ? 1.5 : 1.65;
  state.roundWinner = winner;

  const diff = getActiveDifficultyConfig(state);
  const playerName = CHARACTERS[state.playerCharacter].name;
  const winFighter = winner === 'nuzul' ? state.nuzul : state.jaki;
  const loseFighter = winner === 'nuzul' ? state.jaki : state.nuzul;
  winFighter.roundsWon += 1;

  if (state.mode === 'endless') {
    if (winner === 'nuzul') {
      state.endlessDefeated += 1;
      if (state.nuzul.hp >= state.nuzul.maxHp) {
        state.perfectRounds += 1;
      }
      state.score += Math.round(
        (750 * state.endlessWave + state.roundTimer * 10 + state.nuzul.hp * 5) * diff.scoreMult
      );
      state.announcement = `GELOMBANG ${state.endlessWave} BERSIH!`;
      state.announcementSub = 'PULIH +35% HP';
    } else {
      state.announcement = 'K.O.!';
      state.announcementSub = `${playerName} TUMBANG DI GEL. ${state.endlessWave}`;
    }
  } else if (winner === 'nuzul' && state.nuzul.hp >= state.nuzul.maxHp) {
    state.perfectRounds += 1;
    state.score += Math.round(1500 * diff.scoreMult);
    state.announcement = 'PERFECT!';
    state.announcementSub = 'K.O.!';
  } else {
    state.announcement = 'K.O.!';
    state.announcementSub = winner === 'nuzul' ? `${playerName} MENANG RONDE` : 'JAKI MENANG RONDE';
  }

  if (state.mode === 'arcade' && winner === 'nuzul') {
    state.score += Math.round((500 + state.roundTimer * 10 + state.nuzul.hp * 6) * diff.scoreMult);
  }

  loseFighter.state = 'ko';
  loseFighter.stateTime = 0;
  emitEvent(state, 'ko', 1.2);
}

function triggerTimeout(state: GameState): void {
  const diff = getActiveDifficultyConfig(state);
  const playerName = CHARACTERS[state.playerCharacter].name;
  const nuzulPct = state.nuzul.hp / state.nuzul.maxHp;
  const jakiPct = state.jaki.hp / state.jaki.maxHp;
  const winner: FighterId = nuzulPct >= jakiPct ? 'nuzul' : 'jaki';
  state.phase = 'ko';
  state.phaseTimer = 1.6;
  state.roundWinner = winner;

  const winFighter = winner === 'nuzul' ? state.nuzul : state.jaki;
  winFighter.roundsWon += 1;
  state.announcement = 'WAKTU HABIS';
  if (state.mode === 'endless' && winner === 'nuzul') {
    state.endlessDefeated += 1;
    state.announcementSub = `GELOMBANG ${state.endlessWave} BERSIH!`;
  } else {
    state.announcementSub = winner === 'nuzul' ? `${playerName} UNGGUL!` : 'JAKI UNGGUL!';
  }

  if (winner === 'nuzul') {
    state.score += Math.round((350 + state.nuzul.hp * 5) * diff.scoreMult);
  }
  emitEvent(state, 'round_start', 1);
}

function resolvePlayerSpecial(
  character: PlayerCharacterId,
  input: InputState,
  facing: 1 | -1
): MoveId {
  const ms = CHARACTERS[character].moves;
  const forward = facing === 1 ? input.right : input.left;
  const back = facing === 1 ? input.left : input.right;
  if (input.down) return ms.specialDown;
  if (forward) return ms.specialForward;
  if (back) return ms.specialBack;
  return ms.specialNeutral;
}

function pushBuffer(state: GameState, action: GameState['nuzulBuffer'][number]['action']): void {
  state.nuzulBuffer.push({ action, timer: INPUT_BUFFER_DURATION });
  if (state.nuzulBuffer.length > 6) {
    state.nuzulBuffer.shift();
  }
}

function consumeBuffer(state: GameState, action: GameState['nuzulBuffer'][number]['action']): boolean {
  const idx = state.nuzulBuffer.findIndex((b) => b.action === action);
  if (idx !== -1) {
    state.nuzulBuffer.splice(idx, 1);
    return true;
  }
  return false;
}

function updatePlayerInput(state: GameState, input: InputState, dt: number): void {
  const f = state.nuzul;
  const prev = state.prevInput;
  const profile = CHARACTERS[state.playerCharacter];
  const ms = profile.moves;

  // Tick input buffers
  for (let i = state.nuzulBuffer.length - 1; i >= 0; i--) {
    state.nuzulBuffer[i].timer -= dt;
    if (state.nuzulBuffer[i].timer <= 0) state.nuzulBuffer.splice(i, 1);
  }

  // Edge triggers
  const justLeft = input.left && !prev.left;
  const justRight = input.right && !prev.right;
  const justUp = input.up && !prev.up;
  const justPunch = input.punch && !prev.punch;
  const justKick = input.kick && !prev.kick;
  const justSpecial = input.special && !prev.special;
  const justSuper = input.superArt && !prev.superArt;
  const justDash = input.dash && !prev.dash;

  if (f.lastTapTimer > 0) f.lastTapTimer -= dt;
  else f.lastTapDir = 0;

  if (justLeft || justRight) {
    const dir: -1 | 1 = justLeft ? -1 : 1;
    if (f.lastTapDir === dir && f.lastTapTimer > 0 && f.dashCooldown <= 0) {
      pushBuffer(state, dir === f.facing ? 'dash_f' : 'dash_b');
      f.lastTapDir = 0;
    } else {
      f.lastTapDir = dir;
      f.lastTapTimer = DOUBLE_TAP_WINDOW;
    }
  }

  if (justUp) pushBuffer(state, 'jump');
  if (justPunch) pushBuffer(state, 'punch');
  if (justKick) pushBuffer(state, 'kick');
  if (justSpecial) pushBuffer(state, 'special');
  if (justSuper) pushBuffer(state, 'superArt');
  if (justDash) {
    const back = f.facing === 1 ? input.left : input.right;
    pushBuffer(state, back ? 'dash_b' : 'dash_f');
  }

  // Check move cancels if currently attacking (smooth combos for ALL 4 characters!)
  if (f.state === 'attack' && f.currentMove) {
    const move = MOVES[f.currentMove];
    const timing = getMoveTiming(move);
    const canCancelWindow =
      f.stateTime >= timing.activeStart &&
      (f.moveDidHit || f.moveDidBlock) &&
      f.stateTime <= timing.total;

    if (canCancelWindow) {
      const superMove = MOVES[ms.superArt];
      if (f.meter >= superMove.meterCost && move.cancelInto.includes(ms.superArt) && consumeBuffer(state, 'superArt')) {
        startMove(state, f, ms.superArt);
        return;
      }
      if (state.nuzulBuffer.some((b) => b.action === 'special')) {
        const spMove = resolvePlayerSpecial(state.playerCharacter, input, f.facing);
        if (move.cancelInto.includes(spMove)) {
          consumeBuffer(state, 'special');
          startMove(state, f, spMove);
          return;
        }
      }
      if (state.nuzulBuffer.some((b) => b.action === 'punch')) {
        const nextPunch: MoveId | null =
          move.id === ms.jab && move.cancelInto.includes(ms.cross)
            ? ms.cross
            : move.id === ms.cross && move.cancelInto.includes(ms.upper)
              ? ms.upper
              : null;
        if (nextPunch) {
          consumeBuffer(state, 'punch');
          startMove(state, f, nextPunch);
          return;
        }
      }
      if (state.nuzulBuffer.some((b) => b.action === 'kick')) {
        const nextKick: MoveId | null =
          input.down && move.cancelInto.includes(ms.lowSweep)
            ? ms.lowSweep
            : (move.id === ms.frontKick || move.id === ms.cross) && move.cancelInto.includes(ms.roundhouse)
              ? ms.roundhouse
              : move.cancelInto.includes(ms.frontKick)
                ? ms.frontKick
                : null;
        if (nextKick) {
          consumeBuffer(state, 'kick');
          startMove(state, f, nextKick);
          return;
        }
      }
    }
    return;
  }

  // Allow player to release manual guard cleanly once blockstun has ended
  if ((f.state === 'block' || f.state === 'block_crouch') && f.stunTime <= 0) {
    if (input.guard) {
      f.state = input.down ? 'block_crouch' : 'block';
      f.vx = 0;
      return;
    }
    f.state = 'idle';
    f.stateTime = 0;
  }

  if (!canAttack(f)) return;

  // Dash check
  if (f.y <= 0 && f.dashCooldown <= 0) {
    if (consumeBuffer(state, 'dash_f')) {
      f.state = 'dash_f';
      f.stateTime = 0;
      f.vx = f.facing * DASH_SPEED * profile.walkSpeedMult;
      f.dashCooldown = 0.34;
      f.scaleX = 1.18;
      f.scaleY = 0.88;
      spawnDust(state, f.x, 6, f.facing);
      emitEvent(state, 'dash', 0.9);
      return;
    }
    if (consumeBuffer(state, 'dash_b')) {
      f.state = 'dash_b';
      f.stateTime = 0;
      f.vx = -f.facing * (DASH_SPEED * 0.92 * profile.walkSpeedMult);
      f.invulnTime = 0.14;
      f.dashCooldown = 0.38;
      f.scaleX = 1.15;
      f.scaleY = 0.9;
      spawnDust(state, f.x, 5, -f.facing);
      emitEvent(state, 'dash', 0.8);
      return;
    }
  }

  // Super Art
  if (f.y <= 0 && f.meter >= MOVES[ms.superArt].meterCost && consumeBuffer(state, 'superArt')) {
    startMove(state, f, ms.superArt);
    return;
  }

  // Special Jurus
  if (f.y <= 0 && consumeBuffer(state, 'special')) {
    startMove(state, f, resolvePlayerSpecial(state.playerCharacter, input, f.facing));
    return;
  }

  // Attacks
  if (consumeBuffer(state, 'punch')) {
    startMove(state, f, f.y > 0 ? ms.airPunch : ms.jab);
    return;
  }
  if (consumeBuffer(state, 'kick')) {
    if (f.y > 0) {
      startMove(state, f, ms.airKick);
    } else if (input.down) {
      startMove(state, f, ms.lowSweep);
    } else {
      startMove(state, f, ms.frontKick);
    }
    return;
  }

  // Movement on ground
  if (f.y <= 0) {
    if (input.guard) {
      f.state = input.down ? 'block_crouch' : 'block';
      f.vx = 0;
      return;
    }

    if (consumeBuffer(state, 'jump')) {
      f.state = 'jump';
      f.stateTime = 0;
      f.vy = JUMP_VELOCITY;
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      f.vx = moveDir * 175 * profile.walkSpeedMult;
      f.y = 1;
      f.scaleX = 0.84;
      f.scaleY = 1.18;
      spawnDust(state, f.x, 5, 0);
      emitEvent(state, 'jump', 0.8);
      return;
    }

    if (input.down) {
      f.state = 'crouch';
      f.vx = 0;
      return;
    }

    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir === 0) {
      f.state = 'idle';
      f.vx = 0;
    } else if (moveDir === f.facing) {
      f.state = 'walk_f';
      f.vx = moveDir * WALK_SPEED_FWD * profile.walkSpeedMult;
    } else {
      f.state = 'walk_b';
      f.vx = moveDir * WALK_SPEED_BACK * profile.walkSpeedMult;
    }
  }
}

function isDefenderHoldingBack(defender: Fighter, input: InputState | null, attacker: Fighter): boolean {
  if (defender.id === 'nuzul' && input) {
    if (input.guard) return true;
    const backKey = defender.facing === 1 ? input.left : input.right;
    return backKey && attacker.state === 'attack';
  }
  return defender.state === 'block' || defender.state === 'block_crouch' || defender.state === 'blockstun';
}

function updateJakiAI(state: GameState, dt: number): { holdBack: boolean; crouching: boolean } {
  const j = state.jaki;
  const n = state.nuzul;
  const diff = getActiveDifficultyConfig(state);
  const dist = Math.abs(n.x - j.x);

  if (j.state !== 'attack' && j.state !== 'hitstun' && j.state !== 'knockdown' && j.state !== 'ko') {
    if (Math.abs(n.x - j.x) > 4) {
      j.facing = n.x >= j.x ? 1 : -1;
    }
  }

  // Handle active AI guard BEFORE !isActionable so Jaki NEVER gets stuck in 'block'
  if (j.aiMode === 'block' || j.state === 'block' || j.state === 'block_crouch') {
    j.aiActionTimer -= dt;
    const stillUnderThreat = n.state === 'attack' && dist < 115;
    if (j.stunTime <= 0 && (j.aiActionTimer <= 0 || !stillUnderThreat)) {
      j.aiMode = 'approach';
      j.state = 'idle';
      j.stateTime = 0;
      j.vx = 0;
      j.aiActionTimer = diff.reactionDelay * 0.35;
    } else {
      return { holdBack: true, crouching: j.state === 'block_crouch' };
    }
  }

  if (j.aiMode === 'telegraph') {
    if (!j.aiPendingMove) {
      j.aiMode = 'approach';
    } else {
      j.aiTelegraphTime -= dt;
      j.vx *= 0.85;
      if (j.aiTelegraphTime <= 0) {
        const m = j.aiPendingMove;
        j.aiPendingMove = null;
        j.aiMode = 'approach';
        j.aiActionTimer = diff.reactionDelay * (0.65 + Math.random() * 0.45);
        startMove(state, j, m);
      }
      return { holdBack: false, crouching: false };
    }
  }

  if (j.state === 'attack' && j.currentMove) {
    const move = MOVES[j.currentMove];
    const timing = getMoveTiming(move);
    if (
      j.moveDidHit &&
      j.stateTime >= timing.activeStart &&
      j.stateTime <= timing.total - 0.03 &&
      move.cancelInto.length > 0 &&
      Math.random() < (0.3 + diff.aggression * 0.7) * dt * 12
    ) {
      const next =
        j.meter >= 50 && move.cancelInto.includes('shadow_rage') && Math.random() < diff.specialChance
          ? 'shadow_rage'
          : move.cancelInto[Math.floor(Math.random() * Math.min(2, move.cancelInto.length))];
      startMove(state, j, next);
    }
    return { holdBack: false, crouching: false };
  }

  if (!isActionable(j) || j.y > 0) {
    return { holdBack: false, crouching: false };
  }

  const threatProj = state.projectiles.find((p) => p.active && p.owner === 'nuzul' && Math.abs(p.x - j.x) < 105);
  if (threatProj && j.aiActionTimer <= 0.28) {
    if (Math.random() < diff.blinkChance + 0.12) {
      startMove(state, j, 'shadow_blink');
      j.aiActionTimer = diff.reactionDelay * 0.55;
      return { holdBack: false, crouching: false };
    }
    if (Math.random() < diff.blockChance + 0.12) {
      j.state = 'block';
      j.stateTime = 0;
      j.vx = 0;
      j.aiMode = 'block';
      j.aiActionTimer = 0.28;
      return { holdBack: true, crouching: false };
    }
  }

  if (n.y > 22 && dist < 86 && Math.random() < diff.antiAirChance * dt * 6) {
    startMove(state, j, 'shadow_upper');
    j.aiActionTimer = diff.reactionDelay + 0.28;
    return { holdBack: false, crouching: false };
  }

  if (n.state === 'attack' && dist < 96 && Math.random() < diff.blockChance * dt * 5.5) {
    const nMove = n.currentMove ? MOVES[n.currentMove] : null;
    const crouch = nMove?.hitLevel === 'low' && Math.random() < 0.7;
    j.state = crouch ? 'block_crouch' : 'block';
    j.stateTime = 0;
    j.vx = 0;
    j.aiMode = 'block';
    j.aiActionTimer = 0.24;
    return { holdBack: true, crouching: crouch };
  }

  j.aiActionTimer -= dt;
  const speed = WALK_SPEED_FWD * 0.96 * diff.jakiSpeedMult;

  if (j.aiActionTimer <= 0) {
    const r = Math.random();
    if (dist > 150) {
      if (j.meter >= 50 && r < diff.specialChance * 0.45 && dist < 220) {
        queueTelegraph(state, j, 'shadow_rage', 0.26);
      } else if (r < diff.blinkChance + 0.08) {
        startMove(state, j, 'shadow_blink');
        j.aiActionTimer = 0.12 + diff.reactionDelay * 0.35;
      } else if (r < 0.48) {
        queueTelegraph(state, j, 'shadow_wave', 0.22);
      } else if (r < 0.78) {
        queueTelegraph(state, j, 'shadow_lunge', 0.24);
      } else {
        j.aiMode = 'approach';
        j.aiActionTimer = 0.26 + Math.random() * 0.18;
      }
    } else if (dist > 74) {
      if (j.meter >= 50 && r < diff.specialChance * 0.42) {
        queueTelegraph(state, j, 'shadow_rage', 0.24);
      } else if (r < 0.32) {
        queueTelegraph(state, j, 'shadow_lunge', 0.22);
      } else if (r < 0.56) {
        startMove(state, j, 'shadow_kick');
        j.aiActionTimer = diff.reactionDelay * 0.85 + 0.18;
      } else if (r < 0.72) {
        queueTelegraph(state, j, 'shadow_wave', 0.2);
      } else if (r < 0.92) {
        j.aiMode = 'approach';
        j.aiActionTimer = 0.22 + Math.random() * 0.14;
      } else {
        j.aiMode = 'retreat';
        j.aiActionTimer = 0.22;
      }
    } else {
      if (j.meter >= 50 && r < 0.28 + diff.specialChance * 0.35) {
        queueTelegraph(state, j, 'shadow_rage', 0.22);
      } else if (r < 0.34) {
        startMove(state, j, 'shadow_jab');
        j.aiActionTimer = diff.reactionDelay * 0.7 + 0.12;
      } else if (r < 0.6) {
        startMove(state, j, 'shadow_claw');
        j.aiActionTimer = diff.reactionDelay * 0.8 + 0.18;
      } else if (r < 0.8) {
        startMove(state, j, 'shadow_sweep');
        j.aiActionTimer = diff.reactionDelay * 0.85 + 0.2;
      } else if (r < 0.92 && j.y <= 0) {
        queueTelegraph(state, j, 'shadow_upper', 0.18);
      } else {
        j.aiMode = 'retreat';
        j.aiActionTimer = 0.2;
      }
    }
  }

  if (j.state !== 'attack' && !j.aiPendingMove) {
    if (j.aiMode === 'retreat' && dist < 130) {
      j.state = 'walk_b';
      j.vx = -j.facing * speed * 0.82;
    } else if (dist > 62) {
      j.state = 'walk_f';
      j.vx = j.facing * speed;
    } else {
      j.state = 'idle';
      j.vx = 0;
    }
  }

  return { holdBack: false, crouching: false };
}

function queueTelegraph(state: GameState, j: Fighter, moveId: MoveId, windup: number): void {
  const diff = getActiveDifficultyConfig(state);
  j.aiMode = 'telegraph';
  j.aiPendingMove = moveId;
  j.aiTelegraphTime = windup * (1.28 - diff.aggression * 0.35);
  j.vx = 0;
  j.state = 'crouch';
  j.stateTime = 0;
  emitEvent(state, 'telegraph', 0.85);
}

function updateFighterPhysicsAndState(
  state: GameState,
  f: Fighter,
  opponent: Fighter,
  dt: number
): void {
  const diff = getActiveDifficultyConfig(state);

  f.stateTime += dt;
  if (f.invulnTime > 0) f.invulnTime = Math.max(0, f.invulnTime - dt);
  if (f.flashTime > 0) f.flashTime = Math.max(0, f.flashTime - dt);
  if (f.dashCooldown > 0) f.dashCooldown = Math.max(0, f.dashCooldown - dt);

  if (f.comboTimer > 0) {
    f.comboTimer -= dt;
    if (f.comboTimer <= 0) {
      f.comboCount = 0;
      f.comboDamage = 0;
    }
  }

  const damp = Math.min(1, dt * 14);
  f.scaleX += (1 - f.scaleX) * damp;
  f.scaleY += (1 - f.scaleY) * damp;

  if (f.ghostHp > f.hp) {
    f.ghostHp = Math.max(f.hp, f.ghostHp - Math.max(24, (f.ghostHp - f.hp) * 2.8) * dt);
  } else {
    f.ghostHp = f.hp;
  }

  if (isActionable(f) && f.y <= 0 && opponent.state !== 'ko') {
    if (Math.abs(opponent.x - f.x) > 4) {
      f.facing = opponent.x >= f.x ? 1 : -1;
    }
  }

  if ((f.state === 'dash_f' || f.state === 'dash_b') && f.stateTime >= DASH_DURATION) {
    f.state = 'idle';
    f.stateTime = 0;
    f.vx *= 0.25;
  }

  if (f.state === 'hitstun' || f.state === 'blockstun') {
    f.stunTime -= dt;
    f.vx *= Math.pow(0.05, dt);
    if (f.stunTime <= 0 && f.y <= 0) {
      f.stunTime = 0;
      f.state = 'idle';
      f.stateTime = 0;
      f.vx = 0;
    }
  } else if (f.state === 'block' || f.state === 'block_crouch') {
    if (f.stunTime > 0) {
      f.stunTime -= dt;
      f.vx *= Math.pow(0.05, dt);
      if (f.stunTime <= 0 && f.y <= 0) {
        f.stunTime = 0;
        f.state = 'idle';
        f.stateTime = 0;
        f.vx = 0;
      }
    } else {
      f.vx *= Math.pow(0.05, dt);
    }
  }

  if (f.state === 'knockdown') {
    f.vx *= Math.pow(0.12, dt);
    if (f.y <= 0) {
      f.stunTime -= dt;
      if (f.stunTime <= 0) {
        f.state = 'wakeup';
        f.stateTime = 0;
        f.invulnTime = WAKEUP_DURATION + 0.14;
      }
    }
  } else if (f.state === 'wakeup') {
    f.vx = 0;
    if (f.stateTime >= WAKEUP_DURATION) {
      f.state = 'idle';
      f.stateTime = 0;
    }
  }

  if (f.state === 'attack' && f.currentMove) {
    const move = MOVES[f.currentMove];
    const timing = getMoveTiming(move);

    if (f.stateTime > timing.activeEnd) {
      f.vx *= Math.pow(0.015, dt);
    } else if (!move.moveVx) {
      f.vx *= Math.pow(0.04, dt);
    }

    if (move.spawnProjectile && f.moveHitCount === 0 && f.stateTime >= timing.activeStart) {
      f.moveHitCount = 1;
      const isGroundWave = move.spawnProjectile === 'table_wave';
      const projX = f.x + f.facing * (isGroundWave ? 32 : 26);
      const projY = f.y + (isGroundWave ? 16 : 42);
      const speed =
        move.spawnProjectile === 'shadow_wave'
          ? 245
          : move.spawnProjectile === 'table_wave'
            ? 255
            : move.spawnProjectile === 'chi_wave'
              ? 305
              : 285;
      state.projectiles.push({
        id: state.nextProjectileId++,
        owner: f.id,
        kind: move.spawnProjectile,
        x: projX,
        y: projY,
        vx: f.facing * speed,
        w: isGroundWave ? 28 : 24,
        h: isGroundWave ? 22 : 18,
        damage: move.damage,
        chipDamage: move.chipDamage,
        hitstun: move.hitstun,
        blockstun: move.blockstun,
        knockbackX: move.knockbackX,
        knockbackY: move.knockbackY,
        life: 2.2,
        active: true,
      });
      if (isGroundWave) {
        spawnDust(state, projX, 7, f.facing);
      }
      emitEvent(state, move.spawnProjectile === 'shadow_wave' ? 'shadow_wave' : 'fireball', 1);
      addShake(state, isGroundWave ? 0.22 : 0.12);
    }

    if (move.teleportBehind && f.moveHitCount === 0 && f.stateTime >= timing.activeStart) {
      f.moveHitCount = 1;
      spawnShadowBurst(state, f.x, f.y + 38, 12);
      const behindX = opponent.x - opponent.facing * 52;
      f.x = Math.max(WALL_LEFT, Math.min(WALL_RIGHT, behindX));
      f.facing = opponent.x >= f.x ? 1 : -1;
      spawnShadowBurst(state, f.x, f.y + 38, 12);
      emitEvent(state, 'blink', 1);
    }

    if (f.stateTime >= timing.total) {
      f.currentMove = null;
      f.state = f.y > 0 ? 'jump' : 'idle';
      f.stateTime = 0;
    }
  }

  f.x += f.vx * dt;
  if (Math.abs(f.vx) > 20 && f.y <= 0 && (f.state === 'walk_f' || f.state === 'walk_b')) {
    f.walkCycle += Math.abs(f.vx) * dt * 0.085;
  } else {
    f.walkCycle += dt * 3;
  }

  if (f.y > 0 || f.vy !== 0) {
    f.y += f.vy * dt;
    f.vy -= GRAVITY * dt;
    if (f.y <= 0) {
      f.y = 0;
      const landedHard = Math.abs(f.vy) > 180;
      f.vy = 0;
      f.scaleX = landedHard ? 1.2 : 1.1;
      f.scaleY = landedHard ? 0.8 : 0.92;
      if (f.state === 'jump' || (f.state === 'attack' && f.currentMove && MOVES[f.currentMove].airOnly)) {
        f.currentMove = null;
        f.state = 'idle';
        f.stateTime = 0;
        f.vx *= 0.2;
      }
      if (landedHard) {
        spawnDust(state, f.x, f.state === 'ko' || f.state === 'knockdown' ? 10 : 5, 0);
        if (f.state === 'knockdown' || f.state === 'ko') {
          addShake(state, 0.28);
        }
        emitEvent(state, 'land', 0.8);
      }
    }
  }

  if (f.x < WALL_LEFT) {
    f.x = WALL_LEFT;
    if (f.state === 'knockdown' && f.vx < -130) {
      f.vx = -f.vx * 0.45;
      spawnDust(state, WALL_LEFT, 5, -1);
    } else if (f.state !== 'attack') {
      f.vx = 0;
    }
  } else if (f.x > WALL_RIGHT) {
    f.x = WALL_RIGHT;
    if (f.state === 'knockdown' && f.vx > 130) {
      f.vx = -f.vx * 0.45;
      spawnDust(state, WALL_RIGHT, 5, 1);
    } else if (f.state !== 'attack') {
      f.vx = 0;
    }
  }

  if (f.id === 'jaki' && Math.random() < dt * (diff.id === 'extreme' ? 20 : 12)) {
    const color =
      diff.id === 'extreme' && Math.random() < 0.3
        ? '#7f121b'
        : Math.random() < 0.5
          ? '#18141f'
          : '#2d2336';
    spawnParticle(
      state,
      f.x + (Math.random() - 0.5) * 28,
      f.y + 8 + Math.random() * 58,
      (Math.random() - 0.5) * 18,
      26 + Math.random() * 34,
      2 + Math.random() * 2.5,
      color,
      0.45 + Math.random() * 0.35,
      -10,
      'shadow'
    );
  }
}

function spawnShadowBurst(state: GameState, x: number, y: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    spawnParticle(
      state,
      x,
      y,
      Math.cos(a) * (40 + Math.random() * 55),
      Math.sin(a) * (40 + Math.random() * 55),
      3 + (i % 2),
      i % 3 === 0 ? '#a81c2b' : '#14121b',
      0.32 + Math.random() * 0.2,
      -15,
      'shadow'
    );
  }
}

function resolvePushboxes(n: Fighter, j: Fighter): void {
  if (n.y > 42 || j.y > 42) return;
  const minDist = FIGHTER_PUSH_HALF_W * 2;
  const dx = j.x - n.x;
  const absDx = Math.abs(dx);
  if (absDx < minDist) {
    const push = (minDist - absDx) * 0.5;
    const dir = dx >= 0 ? 1 : -1;
    n.x -= dir * push;
    j.x += dir * push;
    n.x = Math.max(WALL_LEFT, Math.min(WALL_RIGHT, n.x));
    j.x = Math.max(WALL_LEFT, Math.min(WALL_RIGHT, j.x));
  }
}

function checkAttackHit(
  state: GameState,
  attacker: Fighter,
  defender: Fighter,
  defenderHoldingBack: boolean,
  defenderCrouching: boolean
): void {
  if (attacker.state !== 'attack' || !attacker.currentMove) return;
  const move = MOVES[attacker.currentMove];
  if (move.spawnProjectile || move.teleportBehind) return;

  const timing = getMoveTiming(move);
  if (attacker.stateTime < timing.activeStart || attacker.stateTime > timing.activeEnd) return;

  const totalHits = move.multiHits ?? 1;
  const elapsedInActive = attacker.stateTime - timing.activeStart;
  const hitIndex = Math.min(totalHits - 1, Math.floor((elapsedInActive / move.active) * totalHits));
  if (attacker.moveHitCount > hitIndex) return;

  const hitbox = getActiveHitbox(attacker, move);
  if (!hitbox) return;
  const hurtbox = getHurtbox(defender);

  if (boxesOverlap(hitbox, hurtbox)) {
    attacker.moveHitCount = hitIndex + 1;
    const hitX = (Math.max(hitbox.left, hurtbox.left) + Math.min(hitbox.right, hurtbox.right)) * 0.5;
    const hitY = (Math.max(hitbox.bottom, hurtbox.bottom) + Math.min(hitbox.top, hurtbox.top)) * 0.5;
    const isFinalHit = hitIndex === totalHits - 1;
    resolveHitOnDefender(
      state,
      attacker,
      defender,
      move.damage,
      move.chipDamage,
      move.hitstun,
      move.blockstun,
      isFinalHit ? move.hitstop : Math.min(0.032, move.hitstop),
      isFinalHit ? move.knockbackX : move.knockbackX * 0.35,
      isFinalHit ? move.knockbackY : 0,
      isFinalHit ? Boolean(move.knockdown) : false,
      move.hitLevel,
      move.weight,
      move.meterGain,
      Boolean(move.isSpecial),
      hitX,
      hitY,
      defenderHoldingBack,
      defenderCrouching
    );
  }
}

function updateProjectiles(
  state: GameState,
  dt: number,
  nuzulInput: InputState,
  jakiAI: { holdBack: boolean; crouching: boolean }
): void {
  for (let i = 0; i < state.projectiles.length; i++) {
    const a = state.projectiles[i];
    if (!a.active) continue;
    for (let k = i + 1; k < state.projectiles.length; k++) {
      const b = state.projectiles[k];
      if (!b.active || a.owner === b.owner) continue;
      if (Math.abs(a.x - b.x) < 24 && Math.abs(a.y - b.y) < 30) {
        a.active = false;
        b.active = false;
        spawnHitBurst(state, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 1, 'special', false);
        emitEvent(state, 'block', 1);
      }
    }
  }

  for (const p of state.projectiles) {
    if (!p.active) continue;
    p.x += p.vx * dt;
    p.life -= dt;

    if (Math.random() < dt * 35) {
      const pColor =
        p.kind === 'fireball'
          ? Math.random() < 0.5 ? '#ffd43b' : '#ff551a'
          : p.kind === 'pbb_wave'
            ? Math.random() < 0.5 ? '#ff334b' : '#f8f9fa'
            : p.kind === 'table_wave'
              ? Math.random() < 0.5 ? '#e0b278' : '#b88346'
              : p.kind === 'chi_wave'
                ? Math.random() < 0.5 ? '#ff8811' : '#ffe066'
                : Math.random() < 0.5 ? '#ff334b' : '#191423';
      spawnParticle(
        state,
        p.x,
        p.y + (Math.random() - 0.5) * 10,
        -p.vx * 0.2,
        (Math.random() - 0.5) * 28,
        2 + Math.random() * 2,
        pColor,
        0.22,
        p.kind === 'table_wave' ? 60 : -15,
        p.kind === 'shadow_wave' ? 'shadow' : p.kind === 'table_wave' ? 'dust' : 'flame'
      );
    }

    if (p.life <= 0 || p.x < -30 || p.x > 510) {
      p.active = false;
      continue;
    }

    const attacker = p.owner === 'nuzul' ? state.nuzul : state.jaki;
    const defender = p.owner === 'nuzul' ? state.jaki : state.nuzul;
    const projBox = { left: p.x - p.w * 0.5, right: p.x + p.w * 0.5, bottom: p.y - p.h * 0.5, top: p.y + p.h * 0.5 };
    const hurtbox = getHurtbox(defender);

    if (boxesOverlap(projBox, hurtbox)) {
      p.active = false;
      const holdingBack =
        defender.id === 'nuzul'
          ? isDefenderHoldingBack(defender, nuzulInput, attacker)
          : jakiAI.holdBack;
      const crouching = defender.id === 'nuzul' ? nuzulInput.down : jakiAI.crouching;
      resolveHitOnDefender(
        state,
        attacker,
        defender,
        p.damage,
        p.chipDamage,
        p.hitstun,
        p.blockstun,
        0.045,
        p.knockbackX,
        p.knockbackY,
        false,
        'mid',
        'special',
        8,
        true,
        p.x,
        p.y,
        holdingBack,
        crouching
      );
    }
  }

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    if (!state.projectiles[i].active) state.projectiles.splice(i, 1);
  }
}

function updateParticlesAndTexts(state: GameState, dt: number): void {
  for (const p of state.particles) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy -= p.gravity * dt;
    if (p.y < 0 && p.kind !== 'shadow') {
      p.y = 0;
      p.vy *= -0.3;
    }
  }
  for (const t of state.floatingTexts) {
    if (!t.active) continue;
    t.life -= dt;
    if (t.life <= 0) {
      t.active = false;
      continue;
    }
    t.y += t.vy * dt;
    t.vy *= Math.pow(0.25, dt);
  }
}

function updateCameraShake(state: GameState, dt: number): void {
  if (state.shakeTrauma > 0) {
    state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 2.8);
    const power = state.shakeTrauma * state.shakeTrauma * 9;
    state.shakeX = (Math.random() - 0.5) * 2 * power;
    state.shakeY = (Math.random() - 0.5) * 2 * power;
  } else {
    state.shakeX = 0;
    state.shakeY = 0;
  }
}

export function stepGameState(state: GameState, input: InputState, rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.elapsedTime += dt;

  updateCameraShake(state, dt);
  updateParticlesAndTexts(state, dt);

  if (state.lastMoveTimer > 0) {
    state.lastMoveTimer -= dt;
    if (state.lastMoveTimer <= 0) state.lastMoveName = '';
  }

  if (state.screen === 'title') {
    if (Math.random() < dt * 11) {
      spawnParticle(
        state,
        state.jaki.x + (Math.random() - 0.5) * 28,
        12 + Math.random() * 54,
        (Math.random() - 0.5) * 16,
        24 + Math.random() * 28,
        2 + Math.random() * 2,
        Math.random() < 0.5 ? '#15121d' : '#2a2034',
        0.55 + Math.random() * 0.35,
        -10,
        'shadow'
      );
    }
    state.prevInput = { ...input };
    return;
  }

  if (state.screen !== 'playing') {
    state.prevInput = { ...input };
    return;
  }

  if (state.superFreezeTimer > 0) {
    state.superFreezeTimer = Math.max(0, state.superFreezeTimer - dt);
    state.prevInput = { ...input };
    return;
  }

  if (state.hitstop > 0) {
    state.hitstop = Math.max(0, state.hitstop - dt);
    if (state.nuzul.flashTime > 0) state.nuzul.flashTime = Math.max(0, state.nuzul.flashTime - dt);
    if (state.jaki.flashTime > 0) state.jaki.flashTime = Math.max(0, state.jaki.flashTime - dt);
    state.prevInput = { ...input };
    return;
  }

  if (state.phase === 'intro') {
    state.phaseTimer -= dt;
    if (state.phaseTimer < 0.55 && state.announcement !== 'FIGHT!') {
      state.announcement = 'FIGHT!';
      state.announcementSub = '';
      emitEvent(state, 'fight', 1);
    }
    if (state.phaseTimer <= 0) {
      state.phase = 'fight';
      state.announcement = '';
      state.announcementSub = '';
    }
    updateFighterPhysicsAndState(state, state.nuzul, state.jaki, dt);
    updateFighterPhysicsAndState(state, state.jaki, state.nuzul, dt);
    state.prevInput = { ...input };
    return;
  }

  if (state.phase === 'ko') {
    state.phaseTimer -= dt;
    const slowDt = dt * 0.52;
    updateFighterPhysicsAndState(state, state.nuzul, state.jaki, slowDt);
    updateFighterPhysicsAndState(state, state.jaki, state.nuzul, slowDt);
    if (state.phaseTimer <= 0) {
      const winner = state.roundWinner ?? 'nuzul';
      const winFighter = winner === 'nuzul' ? state.nuzul : state.jaki;
      if (winFighter.state !== 'ko') winFighter.state = 'victory';

      if (state.mode === 'endless') {
        if (winner === 'nuzul') {
          startNextEndlessWave(state);
        } else {
          state.phase = 'match_end';
          state.winner = 'jaki';
          state.announcement = `GELOMBANG ${state.endlessWave}`;
          state.announcementSub = `${state.endlessDefeated} JAKI TUMBANG`;
          state.phaseTimer = 1.1;
          emitEvent(state, 'defeat', 1.1);
        }
      } else if (state.nuzul.roundsWon >= ROUNDS_TO_WIN || state.jaki.roundsWon >= ROUNDS_TO_WIN) {
        const playerName = CHARACTERS[state.playerCharacter].name;
        state.phase = 'match_end';
        state.winner = state.nuzul.roundsWon >= ROUNDS_TO_WIN ? 'nuzul' : 'jaki';
        state.announcement = state.winner === 'nuzul' ? `${playerName} MENANG!` : 'JAKI MENANG!';
        state.announcementSub = '';
        state.phaseTimer = 1.1;
        emitEvent(state, state.winner === 'nuzul' ? 'victory' : 'defeat', 1.1);
      } else {
        startNextRound(state);
      }
    }
    state.prevInput = { ...input };
    return;
  }

  if (state.phase === 'match_end') {
    state.phaseTimer -= dt;
    updateFighterPhysicsAndState(state, state.nuzul, state.jaki, dt);
    updateFighterPhysicsAndState(state, state.jaki, state.nuzul, dt);
    if (state.phaseTimer <= 0) {
      state.screen = 'gameover';
    }
    state.prevInput = { ...input };
    return;
  }

  // ===== ACTIVE FIGHT PHASE =====
  state.matchElapsed += dt;
  state.roundTimer = Math.max(0, state.roundTimer - dt);
  if (state.roundTimer <= 0) {
    triggerTimeout(state);
    state.prevInput = { ...input };
    return;
  }

  updatePlayerInput(state, input, dt);
  const jakiAI = updateJakiAI(state, dt);

  updateFighterPhysicsAndState(state, state.nuzul, state.jaki, dt);
  updateFighterPhysicsAndState(state, state.jaki, state.nuzul, dt);
  resolvePushboxes(state.nuzul, state.jaki);

  const nuzulHoldingBack = isDefenderHoldingBack(state.nuzul, input, state.jaki);
  const nuzulCrouching = input.down || state.nuzul.state === 'block_crouch' || state.nuzul.state === 'crouch';

  checkAttackHit(state, state.nuzul, state.jaki, jakiAI.holdBack, jakiAI.crouching);
  if (state.phase === 'fight') {
    checkAttackHit(state, state.jaki, state.nuzul, nuzulHoldingBack, nuzulCrouching);
  }

  if (state.phase === 'fight') {
    updateProjectiles(state, dt, input, jakiAI);
  }

  state.prevInput = { ...input };
}

export function drainEvents(state: GameState): GameEventType[] {
  if (state.events.length === 0) return [];
  const types = state.events.map((e) => e.type);
  state.events.length = 0;
  return types;
}

export function buildHudSnapshot(state: GameState): HudSnapshot {
  return {
    screen: state.screen,
    mode: state.mode,
    playerCharacter: state.playerCharacter,
    phase: state.phase,
    roundNumber: state.roundNumber,
    endlessWave: state.endlessWave,
    endlessDefeated: state.endlessDefeated,
    timer: Math.ceil(state.roundTimer),
    difficulty: state.difficulty,
    nuzulHp: Math.round(state.nuzul.hp),
    nuzulMaxHp: state.nuzul.maxHp,
    nuzulGhostHp: state.nuzul.ghostHp,
    nuzulMeter: Math.floor(state.nuzul.meter),
    nuzulRounds: state.nuzul.roundsWon,
    nuzulCombo: state.nuzul.comboCount,
    nuzulComboDamage: state.nuzul.comboDamage,
    jakiHp: Math.round(state.jaki.hp),
    jakiMaxHp: state.jaki.maxHp,
    jakiGhostHp: state.jaki.ghostHp,
    jakiMeter: Math.floor(state.jaki.meter),
    jakiRounds: state.jaki.roundsWon,
    jakiCombo: state.jaki.comboCount,
    score: Math.round(state.score),
    maxCombo: state.maxCombo,
    announcement: state.announcement,
    announcementSub: state.announcementSub,
    lastMoveName: state.lastMoveName,
    jakiTelegraph: state.jaki.aiMode === 'telegraph',
    superFreezeActive: state.superFreezeTimer > 0,
    winner: state.winner,
  };
}
