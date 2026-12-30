/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Volume2, VolumeX } from 'lucide-react';
import { ArcadeHud } from './components/ArcadeHud';
import { GameCanvas, type GameController } from './components/GameCanvas';
import { MobileControls } from './components/MobileControls';
import { MoveListModal } from './components/MoveListModal';
import { GameOverModal, PauseModal } from './components/StatusModals';
import { arcadeAudio } from './game/audio';
import { buildHudSnapshot, createInitialGameState } from './game/engine';
import { CHARACTERS, CHARACTER_ORDER, DIFFICULTIES, DIFFICULTY_ORDER } from './game/moves';
import { createPortraitDataUrl } from './game/pixelArt';
import { loadProgress, recordMatchResult } from './game/storage';
import type {
  DifficultyId,
  GameMode,
  GameScreen,
  GameState,
  HudSnapshot,
  InputState,
  MatchStats,
  PlayerCharacterId,
  SaveProgress,
} from './game/types';

function detectAutostart(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

function detectTouchDevice(): boolean {
  try {
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      window.innerWidth < 768
    );
  } catch {
    return false;
  }
}

function TitleEmblem() {
  return (
    <svg
      viewBox="0 0 560 112"
      className="h-auto w-full max-w-[270px] drop-shadow-[0_5px_0_#14182b] sm:max-w-[390px]"
      role="img"
      aria-label="Nuzul Fighter"
    >
      <defs>
        <linearGradient id="goldTitle" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff176" />
          <stop offset="52%" stopColor="#ffb703" />
          <stop offset="100%" stopColor="#e85d04" />
        </linearGradient>
        <linearGradient id="redRibbon" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#851414" />
          <stop offset="50%" stopColor="#d92626" />
          <stop offset="100%" stopColor="#851414" />
        </linearGradient>
      </defs>

      <rect x="64" y="8" width="432" height="56" fill="#14182b" rx="4" />
      <rect x="68" y="12" width="424" height="48" fill="#232945" stroke="#f4e6c8" strokeWidth="3" rx="2" />
      <polygon points="82,36 90,28 98,36 90,44" fill="#d92626" />
      <polygon points="86,36 90,32 94,36 90,40" fill="#f4e6c8" />
      <polygon points="462,36 470,28 478,36 470,44" fill="#d92626" />
      <polygon points="466,36 470,32 474,36 470,40" fill="#f4e6c8" />

      <text
        x="280"
        y="50"
        textAnchor="middle"
        fontFamily="'Press Start 2P', monospace"
        fontSize="40"
        fontWeight="900"
        fill="url(#goldTitle)"
        stroke="#14182b"
        strokeWidth="8"
        paintOrder="stroke fill"
        letterSpacing="6"
      >
        NUZUL
      </text>

      <rect x="130" y="61" width="300" height="38" fill="#14182b" />
      <rect x="134" y="65" width="292" height="30" fill="url(#redRibbon)" stroke="#f4e6c8" strokeWidth="3" />
      <text
        x="280"
        y="89"
        textAnchor="middle"
        fontFamily="'Press Start 2P', monospace"
        fontSize="22"
        fontWeight="700"
        fill="#f4e6c8"
        stroke="#14182b"
        strokeWidth="5"
        paintOrder="stroke fill"
        letterSpacing="5"
      >
        FIGHTER
      </text>
    </svg>
  );
}

export default function App() {
  const autostart = useRef(detectAutostart()).current;
  const controllerRef = useRef<GameController | null>(null);

  const [mode, setMode] = useState<GameMode>('arcade');
  const [playerCharacter, setPlayerCharacter] = useState<PlayerCharacterId>('nuzul');
  const [difficulty, setDifficulty] = useState<DifficultyId>('normal');
  const [screen, setScreen] = useState<GameScreen>(autostart ? 'playing' : 'title');
  const [muted, setMuted] = useState(false);
  const [showMoveList, setShowMoveList] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => detectTouchDevice());
  const [progress, setProgress] = useState<SaveProgress>(() => loadProgress());
  const [matchStats, setMatchStats] = useState<MatchStats | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() =>
    buildHudSnapshot(createInitialGameState('normal', autostart ? 'playing' : 'title', 'nuzul', 'arcade'))
  );

  // Pre-generate crisp 48x48 pixel portraits once for the character select strip
  const portraits = useMemo(
    () => ({
      nuzul: createPortraitDataUrl('nuzul'),
      rifky: createPortraitDataUrl('rifky'),
      aurel: createPortraitDataUrl('aurel'),
      diego: createPortraitDataUrl('diego'),
    }),
    []
  );

  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 768) {
        setShowTouchControls(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleStart = useCallback(
    (diffOverride?: DifficultyId) => {
      const targetDiff = diffOverride ?? difficulty;
      setDifficulty(targetDiff);
      setMatchStats(null);
      setShowMoveList(false);
      setScreen('playing');
      document.body.dataset.state = 'playing';
      (document.activeElement as HTMLElement | null)?.blur?.();
      controllerRef.current?.startMatch(targetDiff, playerCharacter, mode);
    },
    [difficulty, playerCharacter, mode]
  );

  const handleDifficultyPick = useCallback((diff: DifficultyId) => {
    setDifficulty(diff);
    controllerRef.current?.setDifficulty(diff);
  }, []);

  const handleCharacterPick = useCallback((charId: PlayerCharacterId) => {
    setPlayerCharacter(charId);
    controllerRef.current?.setPlayerCharacter(charId);
  }, []);

  const handleModePick = useCallback((nextMode: GameMode) => {
    setMode(nextMode);
    controllerRef.current?.setMode(nextMode);
  }, []);

  const handleTogglePause = useCallback(() => {
    if (showMoveList) {
      setShowMoveList(false);
      return;
    }
    setScreen((prev) => {
      if (prev === 'playing') {
        controllerRef.current?.setScreen('paused');
        return 'paused';
      }
      if (prev === 'paused') {
        controllerRef.current?.setScreen('playing');
        return 'playing';
      }
      return prev;
    });
  }, [showMoveList]);

  const handleToggleMute = useCallback(() => {
    arcadeAudio.unlock();
    setMuted(arcadeAudio.toggleMute());
  }, []);

  const handleOpenMoveList = useCallback(() => {
    setShowMoveList((prev) => {
      const next = !prev;
      if (next && screen === 'playing') {
        controllerRef.current?.setScreen('paused');
        setScreen('paused');
      }
      return next;
    });
  }, [screen]);

  const handleCloseMoveList = useCallback(() => {
    setShowMoveList(false);
  }, []);

  const handleReturnTitle = useCallback(() => {
    setShowMoveList(false);
    setMatchStats(null);
    setScreen('title');
    document.body.dataset.state = 'title';
    controllerRef.current?.clearInputs();
    controllerRef.current?.setScreen('title');
    controllerRef.current?.setDifficulty(difficulty);
    controllerRef.current?.setPlayerCharacter(playerCharacter);
    controllerRef.current?.setMode(mode);
  }, [difficulty, playerCharacter, mode]);

  const handleMatchEnd = useCallback((state: GameState) => {
    const winner = state.winner ?? 'jaki';
    const { progress: updated, isNewBest, isNewEndlessBest } = recordMatchResult(
      Math.round(state.score),
      state.maxCombo,
      winner,
      state.difficulty,
      state.mode,
      state.endlessWave,
      state.endlessDefeated
    );
    setProgress(updated);
    setMatchStats({
      winner,
      mode: state.mode,
      playerCharacter: state.playerCharacter,
      difficulty: state.difficulty,
      score: Math.round(state.score),
      bestScore: updated.bestScore,
      maxCombo: state.maxCombo,
      roundsWon: state.nuzul.roundsWon,
      jakiRoundsWon: state.jaki.roundsWon,
      elapsedSeconds: state.matchElapsed,
      jakiHpRemaining: Math.round(state.jaki.hp),
      nuzulHpRemaining: Math.round(state.nuzul.hp),
      perfectRounds: state.perfectRounds,
      specialsLanded: state.specialsLanded,
      isNewBest,
      endlessWave: state.endlessWave,
      endlessDefeated: state.endlessDefeated,
      bestEndlessWave: updated.bestEndlessWave,
      isNewEndlessBest,
    });
    setScreen('gameover');
    document.body.dataset.state = 'gameover';
  }, []);

  const handleHudUpdate = useCallback((snapshot: HudSnapshot) => {
    setHud(snapshot);
  }, []);

  const handleTouchInput = useCallback((key: keyof InputState, pressed: boolean) => {
    controllerRef.current?.setInputKey(key, pressed);
  }, []);

  useEffect(() => {
    if (screen !== 'title' || showMoveList) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, showMoveList, handleStart]);

  const totalWins = Object.values(progress.winsByDifficulty).reduce((a, b) => a + b, 0);
  const selectedProfile = CHARACTERS[playerCharacter];

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#11131d]">
      {/* Isolated Full-Viewport Pixel Art Game Canvas */}
      <div className="fixed inset-0 flex items-center justify-center bg-[#11131d]">
        <GameCanvas
          initialDifficulty={difficulty}
          initialCharacter={playerCharacter}
          initialMode={mode}
          autostart={autostart}
          onHudUpdate={handleHudUpdate}
          onMatchEnd={handleMatchEnd}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
          onOpenMoveList={handleOpenMoveList}
          controllerRef={controllerRef}
        />
      </div>

      {/* === TITLE SCREEN OVERLAY (Live animated fighter vs Jaki visible below!) === */}
      {screen === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-3 py-3 sm:px-4 sm:py-4">
          {/* Top bar: Rekor + Jurus/Audio */}
          <div className="flex w-full max-w-[1280px] items-center justify-between">
            <div className="font-arcade text-stroke-dark text-[9px] text-[#f4e6c8] tabular-nums sm:text-[10px]">
              {mode === 'endless'
                ? progress.bestEndlessWave > 0
                  ? `REKOR ENDLESS: GEL. ${progress.bestEndlessWave}`
                  : 'MODE ENDLESS VS JAKI'
                : progress.bestScore > 0
                  ? `REKOR ${progress.bestScore}${totalWins > 0 ? ` · ${totalWins} MENANG` : ''}`
                  : `${selectedProfile.name} VS JAKI`}
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMoveList(true)}
                aria-label="Lihat daftar jurus"
                className="arcade-btn flex h-8 items-center gap-1.5 bg-[#2a3152] px-2.5 font-arcade text-[9px] text-[#f4e6c8] sm:h-9 sm:px-3"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">JURUS</span>
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
                className="arcade-btn flex h-8 w-8 items-center justify-center bg-[#2a3152] text-[#f4e6c8] sm:h-9 sm:w-9"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Upper calm ceiling zone: Title Emblem + Mode + Character Select + Difficulty + Start */}
          <div className="pointer-events-auto mb-auto mt-1 flex flex-col items-center gap-2 sm:mt-2 sm:gap-2.5">
            <TitleEmblem />

            {/* Game Mode Toggle: ARCADE vs ENDLESS */}
            <div
              role="group"
              aria-label="Pilih mode permainan"
              className="flex items-center gap-2"
            >
              <button
                type="button"
                data-mode="arcade"
                aria-pressed={mode === 'arcade'}
                onClick={() => handleModePick('arcade')}
                className={`arcade-btn px-3.5 py-1.5 font-arcade text-[9px] sm:px-4 sm:text-[10px] ${
                  mode === 'arcade'
                    ? 'bg-[#ffd43b] text-[#14182b]'
                    : 'bg-[#1f2642]/95 text-[#f4e6c8]'
                }`}
              >
                ARCADE
              </button>
              <button
                type="button"
                data-mode="endless"
                aria-pressed={mode === 'endless'}
                onClick={() => handleModePick('endless')}
                className={`arcade-btn px-3.5 py-1.5 font-arcade text-[9px] sm:px-4 sm:text-[10px] ${
                  mode === 'endless'
                    ? 'bg-[#d92626] text-[#ffd43b]'
                    : 'bg-[#1f2642]/95 text-[#f4e6c8]'
                }`}
              >
                ENDLESS
              </button>
            </div>

            {/* 4-Character Roster Selector (Nuzul, Rifky, Aurel, Diego) */}
            <div
              role="group"
              aria-label="Pilih karakter petarung"
              className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
            >
              {CHARACTER_ORDER.map((id) => {
                const profile = CHARACTERS[id];
                const active = playerCharacter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-character={id}
                    aria-pressed={active}
                    onClick={() => handleCharacterPick(id)}
                    className={`arcade-btn flex items-center gap-1.5 px-2 py-1 text-left sm:gap-2 sm:px-2.5 sm:py-1.5 ${
                      active
                        ? 'bg-[#ffd43b] text-[#14182b]'
                        : 'bg-[#1a2038]/95 text-[#f4e6c8]'
                    }`}
                  >
                    <img
                      src={portraits[id]}
                      alt={profile.name}
                      className="pixelated h-7 w-7 shrink-0 border-2 border-[#14182b] sm:h-9 sm:w-9"
                    />
                    <div className="pr-1">
                      <div className="font-arcade text-[8px] leading-tight sm:text-[9px]">
                        {profile.name}
                      </div>
                      <div
                        className={`font-pixel text-[8px] leading-tight ${
                          active ? 'text-[#2b2116]' : 'text-[#c2c9e0]'
                        }`}
                      >
                        {profile.title}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Arcade Difficulty Selector OR Endless Description */}
            {mode === 'arcade' ? (
              <div
                role="group"
                aria-label="Pilih tingkat kesulitan"
                className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
              >
                {DIFFICULTY_ORDER.map((id) => {
                  const cfg = DIFFICULTIES[id];
                  const active = difficulty === id;
                  const wins = progress.winsByDifficulty[id] ?? 0;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleDifficultyPick(id)}
                      className={`arcade-btn px-2.5 py-1 font-arcade text-[8px] sm:px-3 sm:py-1.5 sm:text-[9px] ${
                        active
                          ? id === 'extreme'
                            ? 'bg-[#d92626] text-white'
                            : 'bg-[#ffd43b] text-[#14182b]'
                          : 'bg-[#1f2642]/95 text-[#f4e6c8]'
                      }`}
                    >
                      {cfg.label}
                      {wins > 0 ? ' ★' : ''}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="font-pixel text-stroke-dark text-[11px] text-[#ffe8a3] sm:text-xs">
                Lawan gelombang Jaki tanpa henti · Pulih +35% HP tiap gelombang!
              </div>
            )}

            {/* Primary Start CTA */}
            <button
              type="button"
              data-start="true"
              onClick={() => handleStart()}
              className="arcade-btn mt-0.5 bg-[#d92626] px-10 py-2 font-arcade text-xs tracking-widest text-[#ffd43b] sm:px-14 sm:py-2.5 sm:text-sm"
            >
              {mode === 'endless' ? 'MULAI ENDLESS' : 'MULAI'}
            </button>
          </div>

          {/* Single flat control hint line at bottom safe margin */}
          <div className="text-center">
            <p className="font-pixel text-stroke-dark text-[10px] tracking-wide text-[#f4e6c8] sm:text-xs">
              PC: A/D Gerak · W Lompat · S Jongkok · G Tangkis · J Pukul · K Tendang · L Jurus · U Super · HP: Tombol Layar
            </p>
          </div>
        </div>
      )}

      {/* === ACTIVE PLAYING / PAUSED HUD === */}
      {(screen === 'playing' || screen === 'paused') && (
        <>
          <ArcadeHud
            hud={hud}
            muted={muted}
            showTouchControls={showTouchControls}
            onToggleMute={handleToggleMute}
            onTogglePause={handleTogglePause}
            onOpenMoveList={handleOpenMoveList}
            onToggleTouchControls={() => setShowTouchControls((v) => !v)}
          />
          {screen === 'playing' && (
            <MobileControls
              visible={showTouchControls}
              superReady={hud.nuzulMeter >= 50}
              onInputChange={handleTouchInput}
            />
          )}
        </>
      )}

      {/* === MODALS === */}
      <PauseModal
        open={screen === 'paused' && !showMoveList}
        onResume={handleTogglePause}
        onRestart={() => handleStart(difficulty)}
        onOpenMoveList={() => setShowMoveList(true)}
        onTitle={handleReturnTitle}
      />

      <GameOverModal
        stats={screen === 'gameover' ? matchStats : null}
        onRematch={(d) => handleStart(d)}
        onTitle={handleReturnTitle}
      />

      <MoveListModal
        open={showMoveList}
        character={playerCharacter}
        onClose={handleCloseMoveList}
      />
    </main>
  );
}
