import { useEffect, useRef } from 'react';
import { arcadeAudio } from '../game/audio';
import {
  buildHudSnapshot,
  createEmptyInput,
  createInitialGameState,
  drainEvents,
  startNewMatch,
  stepGameState,
} from '../game/engine';
import { RENDER_HEIGHT, RENDER_WIDTH, renderGameFrame } from '../game/pixelArt';
import type {
  DifficultyId,
  GameMode,
  GameScreen,
  GameState,
  HudSnapshot,
  InputState,
  PlayerCharacterId,
} from '../game/types';

export interface GameController {
  startMatch: (difficulty: DifficultyId, character: PlayerCharacterId, mode: GameMode) => void;
  setScreen: (screen: GameScreen) => void;
  setDifficulty: (difficulty: DifficultyId) => void;
  setPlayerCharacter: (character: PlayerCharacterId) => void;
  setMode: (mode: GameMode) => void;
  getState: () => GameState;
  setInputKey: (key: keyof InputState, pressed: boolean) => void;
  clearInputs: () => void;
}

interface GameCanvasProps {
  initialDifficulty: DifficultyId;
  initialCharacter: PlayerCharacterId;
  initialMode: GameMode;
  autostart: boolean;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (state: GameState) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onOpenMoveList: () => void;
  controllerRef: React.MutableRefObject<GameController | null>;
}

export function GameCanvas({
  initialDifficulty,
  initialCharacter,
  initialMode,
  autostart,
  onHudUpdate,
  onMatchEnd,
  onTogglePause,
  onToggleMute,
  onOpenMoveList,
  controllerRef,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const keyInputRef = useRef<InputState>(createEmptyInput());
  const touchInputRef = useRef<InputState>(createEmptyInput());
  const fireballHeldRef = useRef(false);
  const matchEndReportedRef = useRef(false);

  const onHudUpdateRef = useRef(onHudUpdate);
  const onMatchEndRef = useRef(onMatchEnd);
  const onTogglePauseRef = useRef(onTogglePause);
  const onToggleMuteRef = useRef(onToggleMute);
  const onOpenMoveListRef = useRef(onOpenMoveList);
  onHudUpdateRef.current = onHudUpdate;
  onMatchEndRef.current = onMatchEnd;
  onTogglePauseRef.current = onTogglePause;
  onToggleMuteRef.current = onToggleMute;
  onOpenMoveListRef.current = onOpenMoveList;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const state = createInitialGameState(
      initialDifficulty,
      autostart ? 'playing' : 'title',
      initialCharacter,
      initialMode
    );
    gameRef.current = state;
    matchEndReportedRef.current = false;

    const clearAllInputs = () => {
      keyInputRef.current = createEmptyInput();
      touchInputRef.current = createEmptyInput();
      fireballHeldRef.current = false;
    };

    const syncTitlePreview = () => {
      if (state.screen === 'title') {
        const fresh = createInitialGameState(
          state.difficulty,
          'title',
          state.playerCharacter,
          state.mode
        );
        state.nuzul = fresh.nuzul;
        state.jaki = fresh.jaki;
        state.endlessWave = 1;
      }
    };

    controllerRef.current = {
      startMatch: (difficulty: DifficultyId, character: PlayerCharacterId, mode: GameMode) => {
        arcadeAudio.unlock();
        clearAllInputs();
        matchEndReportedRef.current = false;
        startNewMatch(state, difficulty, character, mode);
        onHudUpdateRef.current(buildHudSnapshot(state));
      },
      setScreen: (screen: GameScreen) => {
        if (screen === 'playing') clearAllInputs();
        state.screen = screen;
        if (screen === 'title') syncTitlePreview();
        onHudUpdateRef.current(buildHudSnapshot(state));
      },
      setDifficulty: (difficulty: DifficultyId) => {
        state.difficulty = difficulty;
        syncTitlePreview();
        onHudUpdateRef.current(buildHudSnapshot(state));
      },
      setPlayerCharacter: (character: PlayerCharacterId) => {
        state.playerCharacter = character;
        syncTitlePreview();
        onHudUpdateRef.current(buildHudSnapshot(state));
      },
      setMode: (mode: GameMode) => {
        state.mode = mode;
        syncTitlePreview();
        onHudUpdateRef.current(buildHudSnapshot(state));
      },
      getState: () => state,
      setInputKey: (key: keyof InputState, pressed: boolean) => {
        if (pressed) arcadeAudio.unlock();
        touchInputRef.current[key] = pressed;
      },
      clearInputs: clearAllInputs,
    };

    onHudUpdateRef.current(buildHudSnapshot(state));

    const mapCode = (code: string, pressed: boolean): boolean => {
      switch (code) {
        case 'KeyA':
        case 'ArrowLeft':
          keyInputRef.current.left = pressed;
          return true;
        case 'KeyD':
        case 'ArrowRight':
          keyInputRef.current.right = pressed;
          return true;
        case 'KeyW':
        case 'ArrowUp':
          keyInputRef.current.up = pressed;
          return true;
        case 'KeyS':
        case 'ArrowDown':
          keyInputRef.current.down = pressed;
          return true;
        case 'KeyG':
        case 'KeyC':
          keyInputRef.current.guard = pressed;
          return true;
        case 'KeyJ':
        case 'KeyZ':
          keyInputRef.current.punch = pressed;
          return true;
        case 'KeyK':
        case 'KeyX':
          keyInputRef.current.kick = pressed;
          return true;
        case 'KeyL':
        case 'Space':
          if (state.screen !== 'playing') return false;
          keyInputRef.current.special = pressed;
          return true;
        case 'KeyI':
          fireballHeldRef.current = pressed;
          return true;
        case 'KeyU':
        case 'KeyV':
          keyInputRef.current.superArt = pressed;
          return true;
        case 'ShiftLeft':
        case 'ShiftRight':
          keyInputRef.current.dash = pressed;
          return true;
        default:
          return false;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat && ['Escape', 'KeyP', 'KeyM', 'KeyH', 'Enter'].includes(e.code)) return;
      arcadeAudio.unlock();

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (state.screen === 'playing' || state.screen === 'paused') {
          e.preventDefault();
          onTogglePauseRef.current();
          return;
        }
      }
      if (e.code === 'KeyM') {
        onToggleMuteRef.current();
        return;
      }
      if (e.code === 'KeyH') {
        onOpenMoveListRef.current();
        return;
      }

      if (mapCode(e.code, true)) {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      mapCode(e.code, false);
    };

    const onBlur = () => {
      clearAllInputs();
    };
    const onVisibility = () => {
      if (document.hidden) clearAllInputs();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);

    let rafId = 0;
    let lastTime = performance.now();
    let lastHudKey = '';
    let lastHudEmitTime = 0;

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;

      const merged: InputState = {
        left: keyInputRef.current.left || touchInputRef.current.left,
        right: keyInputRef.current.right || touchInputRef.current.right,
        up: keyInputRef.current.up || touchInputRef.current.up,
        down: keyInputRef.current.down || touchInputRef.current.down,
        guard: keyInputRef.current.guard || touchInputRef.current.guard,
        punch: keyInputRef.current.punch || touchInputRef.current.punch,
        kick: keyInputRef.current.kick || touchInputRef.current.kick,
        special: keyInputRef.current.special || touchInputRef.current.special,
        superArt: keyInputRef.current.superArt || touchInputRef.current.superArt,
        dash: keyInputRef.current.dash || touchInputRef.current.dash,
      };

      if (fireballHeldRef.current && state.screen === 'playing') {
        merged.special = true;
        merged.down = false;
        if (state.nuzul.facing === 1) {
          merged.left = true;
          merged.right = false;
        } else {
          merged.right = true;
          merged.left = false;
        }
      }

      stepGameState(state, merged, rawDt);

      const events = drainEvents(state);
      for (const ev of events) {
        arcadeAudio.play(ev);
      }

      renderGameFrame(ctx, state);

      if (state.screen === 'gameover' && !matchEndReportedRef.current) {
        matchEndReportedRef.current = true;
        onMatchEndRef.current(state);
      }

      const hudKey = [
        state.screen,
        state.mode,
        state.playerCharacter,
        state.phase,
        state.roundNumber,
        state.endlessWave,
        state.endlessDefeated,
        Math.ceil(state.roundTimer),
        Math.round(state.nuzul.hp),
        Math.round(state.jaki.hp),
        Math.floor(state.nuzul.meter),
        Math.floor(state.jaki.meter),
        state.nuzul.roundsWon,
        state.jaki.roundsWon,
        state.nuzul.comboCount,
        state.jaki.comboCount,
        Math.round(state.score),
        state.announcement,
        state.lastMoveName,
        state.jaki.aiMode === 'telegraph' ? 1 : 0,
        state.superFreezeTimer > 0 ? 1 : 0,
      ].join('|');

      const ghostAnimating =
        state.nuzul.ghostHp > state.nuzul.hp + 0.3 ||
        state.jaki.ghostHp > state.jaki.hp + 0.3;

      if (hudKey !== lastHudKey || (ghostAnimating && now - lastHudEmitTime > 40)) {
        lastHudKey = hudKey;
        lastHudEmitTime = now;
        onHudUpdateRef.current(buildHudSnapshot(state));
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={RENDER_WIDTH}
      height={RENDER_HEIGHT}
      data-testid="game-canvas"
      className="pixelated block h-full w-full object-contain"
    />
  );
}
