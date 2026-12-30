import type { DifficultyId, GameMode, SaveProgress } from './types';

const STORAGE_KEY = 'nuzul_fighter_progress_v1';

const DEFAULT_PROGRESS: SaveProgress = {
  bestScore: 0,
  bestCombo: 0,
  bestEndlessWave: 0,
  bestEndlessScore: 0,
  winsByDifficulty: {
    easy: 0,
    normal: 0,
    hard: 0,
    extreme: 0,
  },
};

export function loadProgress(): SaveProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS, winsByDifficulty: { ...DEFAULT_PROGRESS.winsByDifficulty } };
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestCombo: typeof parsed.bestCombo === 'number' ? parsed.bestCombo : 0,
      bestEndlessWave: typeof parsed.bestEndlessWave === 'number' ? parsed.bestEndlessWave : 0,
      bestEndlessScore: typeof parsed.bestEndlessScore === 'number' ? parsed.bestEndlessScore : 0,
      winsByDifficulty: {
        easy: parsed.winsByDifficulty?.easy ?? 0,
        normal: parsed.winsByDifficulty?.normal ?? 0,
        hard: parsed.winsByDifficulty?.hard ?? 0,
        extreme: parsed.winsByDifficulty?.extreme ?? 0,
      },
    };
  } catch {
    return { ...DEFAULT_PROGRESS, winsByDifficulty: { ...DEFAULT_PROGRESS.winsByDifficulty } };
  }
}

export function recordMatchResult(
  score: number,
  maxCombo: number,
  winner: 'nuzul' | 'jaki',
  difficulty: DifficultyId,
  mode: GameMode = 'arcade',
  endlessWave = 1,
  endlessDefeated = 0
): { progress: SaveProgress; isNewBest: boolean; isNewEndlessBest: boolean } {
  const progress = loadProgress();
  const isNewBest = score > progress.bestScore;
  if (isNewBest) progress.bestScore = score;
  if (maxCombo > progress.bestCombo) progress.bestCombo = maxCombo;

  let isNewEndlessBest = false;
  if (mode === 'endless') {
    if (endlessWave > progress.bestEndlessWave) {
      progress.bestEndlessWave = endlessWave;
      isNewEndlessBest = endlessDefeated > 0;
    }
    if (score > progress.bestEndlessScore) {
      progress.bestEndlessScore = score;
    }
  } else if (winner === 'nuzul') {
    progress.winsByDifficulty[difficulty] = (progress.winsByDifficulty[difficulty] ?? 0) + 1;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors safely
  }
  return { progress, isNewBest, isNewEndlessBest };
}
