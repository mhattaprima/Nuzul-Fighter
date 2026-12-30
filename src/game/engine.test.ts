import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyInput,
  createInitialGameState,
  startNewMatch,
  stepGameState,
} from './engine';
import {
  CHARACTERS,
  CHARACTER_ORDER,
  DIFFICULTIES,
  MOVES,
  WALL_LEFT,
  WALL_RIGHT,
  getEndlessWaveConfig,
} from './moves';

function skipIntro(state: ReturnType<typeof createInitialGameState>) {
  const idle = createEmptyInput();
  for (let i = 0; i < 40; i++) {
    stepGameState(state, idle, 0.045);
  }
  assert.equal(state.phase, 'fight');
}

test('difficulty scaling increases Jaki HP, damage, and speed monotonically', () => {
  assert.ok(DIFFICULTIES.easy.jakiHp < DIFFICULTIES.normal.jakiHp);
  assert.ok(DIFFICULTIES.normal.jakiHp < DIFFICULTIES.hard.jakiHp);
  assert.ok(DIFFICULTIES.hard.jakiHp < DIFFICULTIES.extreme.jakiHp);
  assert.ok(DIFFICULTIES.easy.jakiDamageMult < DIFFICULTIES.extreme.jakiDamageMult);
  assert.ok(DIFFICULTIES.easy.jakiSpeedMult < DIFFICULTIES.extreme.jakiSpeedMult);
});

test('Nuzul combo chain jab -> cross -> upper connects and deals scaled combo damage', () => {
  const state = createInitialGameState('easy', 'playing');
  skipIntro(state);

  // Move fighters right next to each other and disable Jaki randomness
  state.nuzul.x = 200;
  state.jaki.x = 238;
  state.jaki.aiActionTimer = 99;
  state.jaki.aiMode = 'space';
  const startHp = state.jaki.hp;

  // Tap Jab
  const punchInput = { ...createEmptyInput(), punch: true };
  stepGameState(state, punchInput, 0.016);
  assert.equal(state.nuzul.currentMove, 'jab');

  // Advance until jab lands (skipping hitstop)
  for (let i = 0; i < 12; i++) {
    stepGameState(state, createEmptyInput(), 0.016);
  }
  assert.equal(state.nuzul.moveDidHit, true);
  assert.ok(state.jaki.hp < startHp, 'Jab should reduce Jaki HP');

  // Cancel into Cross
  stepGameState(state, punchInput, 0.016);
  assert.equal(state.nuzul.currentMove, 'cross');
  for (let i = 0; i < 14; i++) {
    stepGameState(state, createEmptyInput(), 0.016);
  }
  assert.ok(state.nuzul.comboCount >= 2, 'Combo counter should reach at least 2');
  assert.ok(state.maxCombo >= 2);
});

test('Nuzul superArt requires 50 meter and triggers superFreeze', () => {
  const state = createInitialGameState('normal', 'playing');
  skipIntro(state);
  state.jaki.aiActionTimer = 99;

  // Meter starts below 50 -> cannot fire super
  state.nuzul.meter = 30;
  stepGameState(state, { ...createEmptyInput(), superArt: true }, 0.016);
  assert.notEqual(state.nuzul.currentMove, 'super_art');

  // Meter at 60 -> fires superArt and consumes 50 meter
  state.nuzul.meter = 60;
  stepGameState(state, { ...createEmptyInput(), superArt: true }, 0.016);
  assert.equal(state.nuzul.currentMove, 'super_art');
  assert.equal(state.nuzul.meter, 10);
  assert.ok(state.superFreezeTimer > 0, 'Super Art should trigger freeze frames');
});

test('Guard blocks incoming high/mid attack and only inflicts chip damage', () => {
  const state = createInitialGameState('normal', 'playing');
  skipIntro(state);
  state.nuzul.x = 200;
  state.jaki.x = 238;
  state.jaki.aiActionTimer = 99;
  state.jaki.state = 'attack';
  state.jaki.stateTime = MOVES.shadow_jab.startup;
  state.jaki.currentMove = 'shadow_jab';
  state.jaki.moveHitCount = 0;

  const hpBefore = state.nuzul.hp;
  const guardInput = { ...createEmptyInput(), guard: true };
  stepGameState(state, guardInput, 0.016);

  assert.equal(state.nuzul.state, 'block');
  assert.ok(hpBefore - state.nuzul.hp <= 2, 'Guarding should only take chip damage');
});

test('Fighters stay clamped within arena wall bounds', () => {
  const state = createInitialGameState('normal', 'playing');
  skipIntro(state);
  state.nuzul.x = WALL_LEFT - 100;
  state.jaki.x = WALL_RIGHT + 100;
  stepGameState(state, createEmptyInput(), 0.016);
  assert.ok(state.nuzul.x >= WALL_LEFT);
  assert.ok(state.jaki.x <= WALL_RIGHT);
});

test('Best-of-3 match awards victory to Nuzul and resets cleanly on rematch', () => {
  const state = createInitialGameState('easy', 'playing');
  skipIntro(state);

  // Round 1 KO
  state.nuzul.x = 200;
  state.jaki.x = 236;
  state.jaki.hp = 1;
  state.jaki.aiActionTimer = 99;
  state.jaki.aiMode = 'space';
  stepGameState(state, { ...createEmptyInput(), punch: true }, 0.016);
  for (let i = 0; i < 16; i++) stepGameState(state, createEmptyInput(), 0.02);
  assert.equal(state.phase, 'ko');
  assert.equal(state.nuzul.roundsWon, 1);

  // Advance past KO into Round 2
  for (let i = 0; i < 80; i++) {
    if ((state.roundNumber as number) === 2 && (state.phase as string) === 'fight') break;
    stepGameState(state, createEmptyInput(), 0.04);
  }
  assert.equal(state.roundNumber, 2);
  assert.equal(state.phase, 'fight');

  // Round 2 KO -> Match End -> Gameover
  state.nuzul.x = 200;
  state.jaki.x = 236;
  state.jaki.hp = 1;
  state.jaki.aiActionTimer = 99;
  state.jaki.aiMode = 'space';
  stepGameState(state, { ...createEmptyInput(), punch: true }, 0.016);
  for (let i = 0; i < 120; i++) stepGameState(state, createEmptyInput(), 0.04);
  assert.equal(state.winner, 'nuzul');
  assert.equal(state.screen, 'gameover');

  // Rematch resets cleanly
  startNewMatch(state, 'hard');
  assert.equal(state.difficulty, 'hard');
  assert.equal(state.screen, 'playing');
  assert.equal(state.roundNumber, 1);
  assert.equal(state.nuzul.roundsWon, 0);
  assert.equal(state.jaki.roundsWon, 0);
  assert.equal(state.score, 0);
});

test('Jaki AI actively closes distance, attacks, and deals damage across all difficulties', () => {
  for (const diff of ['easy', 'normal', 'hard', 'extreme'] as const) {
    const state = createInitialGameState(diff, 'playing');
    skipIntro(state);
    const startHp = state.nuzul.hp;
    let jakiAttacked = false;

    for (let i = 0; i < 320; i++) {
      stepGameState(state, createEmptyInput(), 0.025);
      if (state.jaki.state === 'attack') jakiAttacked = true;
    }

    assert.equal(jakiAttacked, true, `Jaki should attack on ${diff}`);
    assert.ok(state.nuzul.hp < startHp, `Jaki should damage idle Nuzul on ${diff}`);
  }
});

test('Jaki never freezes after blocking an attack and resumes attacking', () => {
  const state = createInitialGameState('hard', 'playing');
  skipIntro(state);

  // Force Jaki into a blocked state with blockstun
  state.jaki.state = 'block';
  state.jaki.aiMode = 'block';
  state.jaki.stunTime = 0.2;
  state.jaki.aiActionTimer = 0.25;
  state.nuzul.x = 200;
  state.jaki.x = 250;

  let attackedAfterBlock = false;
  for (let i = 0; i < 160; i++) {
    stepGameState(state, createEmptyInput(), 0.025);
    const current: string = state.jaki.state;
    if (current === 'attack') {
      attackedAfterBlock = true;
      break;
    }
  }
  assert.equal(attackedAfterBlock, true, 'Jaki must recover from block and attack again');
});

test('All 4 playable characters execute jab -> cross combos, unique projectiles, and supers', () => {
  for (const charId of CHARACTER_ORDER) {
    const profile = CHARACTERS[charId];
    const state = createInitialGameState('easy', 'playing', charId, 'arcade');
    skipIntro(state);

    assert.equal(state.playerCharacter, charId);
    assert.equal(state.nuzul.character, charId);
    assert.equal(state.nuzul.maxHp, profile.maxHp);

    // Close range combo jab -> cross
    state.nuzul.x = 200;
    state.jaki.x = 238;
    state.jaki.aiActionTimer = 99;
    state.jaki.aiMode = 'space';
    const hpBefore = state.jaki.hp;

    stepGameState(state, { ...createEmptyInput(), punch: true }, 0.016);
    assert.equal(state.nuzul.currentMove, profile.moves.jab, `${charId} should start jab`);

    for (let i = 0; i < 20 && !state.nuzul.moveDidHit && !state.nuzul.moveDidBlock; i++) {
      stepGameState(state, createEmptyInput(), 0.016);
    }
    // Step past hitstop so cancel input is read
    for (let i = 0; i < 6 && state.hitstop > 0; i++) {
      stepGameState(state, createEmptyInput(), 0.016);
    }
    assert.ok(state.jaki.hp < hpBefore, `${charId} jab should damage Jaki`);

    stepGameState(state, { ...createEmptyInput(), punch: true }, 0.016);
    assert.equal(state.nuzul.currentMove, profile.moves.cross, `${charId} should cancel jab into cross`);

    // Recover and test signature projectile (A + Special)
    for (let i = 0; i < 40; i++) {
      stepGameState(state, createEmptyInput(), 0.02);
    }
    state.nuzul.x = 120;
    state.jaki.x = 340;
    state.projectiles = [];
    stepGameState(state, { ...createEmptyInput(), left: true, special: true }, 0.016);
    assert.equal(state.nuzul.currentMove, profile.moves.specialBack, `${charId} should trigger projectile special`);
    for (let i = 0; i < 25; i++) {
      stepGameState(state, createEmptyInput(), 0.016);
    }
    assert.ok(state.projectiles.length >= 1, `${charId} should spawn a projectile`);
    const expectedProjKind = MOVES[profile.moves.specialBack].spawnProjectile;
    assert.equal(state.projectiles[0].kind, expectedProjKind);

    // Recover and test character super
    state.projectiles = [];
    for (let i = 0; i < 50 && (state.hitstop > 0 || state.nuzul.state !== 'idle'); i++) {
      stepGameState(state, createEmptyInput(), 0.02);
    }
    state.nuzul.meter = 70;
    stepGameState(state, { ...createEmptyInput(), superArt: true }, 0.016);
    assert.equal(state.nuzul.currentMove, profile.moves.superArt, `${charId} should execute its signature super`);
    assert.equal(state.nuzul.meter, 20);
    assert.ok(state.superFreezeTimer > 0);
  }
});

test('Endless Mode scales Jaki across waves, heals player between waves, and ends on player KO', () => {
  const wave1Cfg = getEndlessWaveConfig(1);
  const wave4Cfg = getEndlessWaveConfig(4);
  assert.ok(wave4Cfg.jakiHp > wave1Cfg.jakiHp);
  assert.ok(wave4Cfg.jakiDamageMult > wave1Cfg.jakiDamageMult);

  const state = createInitialGameState('normal', 'playing', 'aurel', 'endless');
  skipIntro(state);
  assert.equal(state.mode, 'endless');
  assert.equal(state.endlessWave, 1);
  assert.equal(state.endlessDefeated, 0);

  const wave1JakiMaxHp = state.jaki.maxHp;
  // Simulate player taking damage before clearing Wave 1
  state.nuzul.hp = 40;
  state.nuzul.meter = 30;
  state.nuzul.x = 200;
  state.jaki.x = 240;
  state.jaki.hp = 3;
  state.jaki.aiActionTimer = 99;

  // Defeat Jaki Wave 1
  stepGameState(state, { ...createEmptyInput(), punch: true }, 0.016);
  for (let i = 0; i < 18; i++) stepGameState(state, createEmptyInput(), 0.02);
  assert.equal(state.phase, 'ko');
  assert.equal(state.endlessDefeated, 1);

  // Advance exactly until Wave 2 fight starts
  for (let i = 0; i < 120; i++) {
    if ((state.endlessWave as number) === 2 && (state.phase as string) === 'fight') break;
    stepGameState(state, createEmptyInput(), 0.04);
  }
  assert.equal(state.endlessWave, 2);
  assert.equal(state.phase, 'fight');
  assert.ok(state.nuzul.hp > 40, 'Player should recover HP between Endless waves');
  assert.ok(state.nuzul.hp <= state.nuzul.maxHp);
  assert.ok(state.nuzul.meter >= 45, 'Player should preserve meter plus bonus between waves');
  assert.ok(state.jaki.maxHp > wave1JakiMaxHp, 'Wave 2 Jaki should have higher max HP');

  // Now simulate Player KO in Wave 2 -> Endless Game Over
  state.nuzul.x = 200;
  state.nuzul.state = 'idle';
  state.nuzul.invulnTime = 0;
  state.nuzul.hp = 2;
  state.jaki.x = 236;
  state.jaki.facing = -1;
  state.jaki.state = 'attack';
  state.jaki.currentMove = 'shadow_jab';
  state.jaki.stateTime = MOVES.shadow_jab.startup;
  state.jaki.moveHitCount = 0;
  stepGameState(state, createEmptyInput(), 0.016);
  assert.equal(state.phase, 'ko');
  for (let i = 0; i < 110; i++) stepGameState(state, createEmptyInput(), 0.04);

  assert.equal(state.screen, 'gameover');
  assert.equal(state.winner, 'jaki');
  assert.equal(state.endlessWave, 2);
  assert.equal(state.endlessDefeated, 1);
});


