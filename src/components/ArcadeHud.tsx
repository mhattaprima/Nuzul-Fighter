import { useMemo } from 'react';
import { BookOpen, Gamepad2, Pause, Volume2, VolumeX } from 'lucide-react';
import { CHARACTERS, DIFFICULTIES, ROUNDS_TO_WIN } from '../game/moves';
import { createPortraitDataUrl } from '../game/pixelArt';
import type { HudSnapshot } from '../game/types';

interface ArcadeHudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouchControls: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenMoveList: () => void;
  onToggleTouchControls: () => void;
}

export function ArcadeHud({
  hud,
  muted,
  showTouchControls,
  onToggleMute,
  onTogglePause,
  onOpenMoveList,
  onToggleTouchControls,
}: ArcadeHudProps) {
  const playerProfile = CHARACTERS[hud.playerCharacter];
  const playerPortrait = useMemo(
    () => createPortraitDataUrl(hud.playerCharacter),
    [hud.playerCharacter]
  );
  const jakiPortrait = useMemo(() => createPortraitDataUrl('jaki'), []);

  const nuzulPct = Math.max(0, Math.min(100, (hud.nuzulHp / hud.nuzulMaxHp) * 100));
  const nuzulGhostPct = Math.max(nuzulPct, Math.min(100, (hud.nuzulGhostHp / hud.nuzulMaxHp) * 100));
  const jakiPct = Math.max(0, Math.min(100, (hud.jakiHp / hud.jakiMaxHp) * 100));
  const jakiGhostPct = Math.max(jakiPct, Math.min(100, (hud.jakiGhostHp / hud.jakiMaxHp) * 100));

  const nuzulSuperReady = hud.nuzulMeter >= 50;
  const isEndless = hud.mode === 'endless';
  const centerLabel = isEndless
    ? `ENDLESS · GEL. ${hud.endlessWave}`
    : DIFFICULTIES[hud.difficulty].label;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-3">
      {/* === TOP ARCADE STATUS BAR === */}
      <div className="mx-auto w-full max-w-[1280px]">
        <div className="mb-1 flex items-center justify-between px-1">
          <div className="flex items-center gap-3">
            <span className="font-arcade text-stroke-dark text-[11px] sm:text-sm tracking-wider text-[#ffd43b]">
              1P
            </span>
            <span className="font-arcade text-stroke-dark hidden text-[10px] text-[#f4e6c8] tabular-nums sm:inline">
              SKOR {hud.score}
            </span>
          </div>

          <span
            data-testid="hud-mode-label"
            className={`font-arcade text-stroke-dark text-[9px] sm:text-[11px] tracking-wider ${
              isEndless ? 'text-[#ff6b6b]' : 'text-[#ffba42]'
            }`}
          >
            {centerLabel}
          </span>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="font-arcade text-stroke-dark mr-1 text-[11px] sm:text-sm tracking-wider text-[#e09f5c]">
              2P
            </span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTouchControls();
              }}
              aria-label={showTouchControls ? 'Sembunyikan tombol layar' : 'Tampilkan tombol layar'}
              title="Tombol Layar"
              className={`pointer-events-auto arcade-btn flex h-7 w-7 items-center justify-center rounded-sm sm:h-8 sm:w-8 ${
                showTouchControls ? 'bg-[#ffd43b] text-[#14182b]' : 'bg-[#2a3152] text-[#f4e6c8]'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMoveList();
              }}
              aria-label="Buka daftar jurus"
              title="Daftar Jurus (H)"
              className="pointer-events-auto arcade-btn flex h-7 w-7 items-center justify-center rounded-sm bg-[#2a3152] text-[#f4e6c8] sm:h-8 sm:w-8"
            >
              <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
              title="Suara (M)"
              className="pointer-events-auto arcade-btn flex h-7 w-7 items-center justify-center rounded-sm bg-[#2a3152] text-[#f4e6c8] sm:h-8 sm:w-8"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Jeda permainan"
              title="Jeda (Esc)"
              className="pointer-events-auto arcade-btn flex h-7 w-7 items-center justify-center rounded-sm bg-[#d92626] text-[#ffffff] sm:h-8 sm:w-8"
            >
              <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        {/* Main Health Bar Row: [Portrait] [HP Bar] [K.O] [HP Bar] [Portrait] */}
        <div className="flex items-start gap-1.5 sm:gap-2.5">
          {/* Active Fighter Portrait Box */}
          <div className="shrink-0 border-[3px] border-[#f4e6c8] bg-[#14182b] shadow-[0_0_0_2px_#14182b]">
            <img
              src={playerPortrait}
              alt={playerProfile.name}
              className="pixelated block h-11 w-11 sm:h-14 sm:w-14"
            />
          </div>

          {/* Center Bars + Names + Timer */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-0">
              <div className="relative h-5 flex-1 overflow-hidden border-[3px] border-r-0 border-[#f4e6c8] bg-[#8b1414] shadow-[0_3px_0_#14182b] sm:h-6">
                <div
                  className="absolute inset-y-0 right-0 bg-[#d92626]"
                  style={{ width: `${nuzulGhostPct}%` }}
                />
                <div
                  className={`absolute inset-y-0 right-0 transition-none ${
                    nuzulPct <= 25 ? 'bg-[#ff9f1c]' : 'bg-[#ffe119]'
                  }`}
                  style={{ width: `${nuzulPct}%` }}
                />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-white/40" />
              </div>

              <div className="z-10 flex h-8 w-11 shrink-0 items-center justify-center border-[3px] border-[#f4e6c8] bg-[#14182b] shadow-[0_3px_0_#14182b] sm:h-9 sm:w-14">
                <span className="font-arcade text-[10px] font-bold tracking-tight text-[#ff4d4d] sm:text-xs">
                  K.O
                </span>
              </div>

              <div className="relative h-5 flex-1 overflow-hidden border-[3px] border-l-0 border-[#f4e6c8] bg-[#8b1414] shadow-[0_3px_0_#14182b] sm:h-6">
                <div
                  className="absolute inset-y-0 left-0 bg-[#d92626]"
                  style={{ width: `${jakiGhostPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#ffe119]"
                  style={{ width: `${jakiPct}%` }}
                />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-white/40" />
              </div>
            </div>

            <div className="mt-1 flex items-start justify-between gap-2 px-0.5">
              {/* Left: Active Fighter Name + Super Meter */}
              <div className="flex w-[40%] flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    data-testid="hud-player-name"
                    className="font-arcade text-stroke-dark text-[11px] tracking-wider sm:text-sm"
                    style={{ color: playerProfile.accentColor }}
                  >
                    {playerProfile.name}
                  </span>
                  <span className="font-arcade text-stroke-dark hidden text-[9px] text-[#f4e6c8] tabular-nums sm:inline">
                    {hud.nuzulHp}/{hud.nuzulMaxHp}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="relative h-2.5 w-full max-w-[180px] overflow-hidden border-2 border-[#14182b] bg-[#1a1f36] shadow-[0_2px_0_rgba(20,24,43,0.8)]">
                    <div
                      className={`h-full transition-none ${
                        nuzulSuperReady ? 'bg-[#ffd43b]' : 'bg-[#3898ec]'
                      }`}
                      style={{ width: `${hud.nuzulMeter}%` }}
                    />
                    <div className="absolute inset-y-0 left-1/2 w-[2px] bg-[#14182b]" />
                  </div>
                  <span
                    className={`font-arcade text-stroke-dark shrink-0 text-[8px] sm:text-[9px] ${
                      nuzulSuperReady ? 'text-[#ffd43b]' : 'text-[#98c5ff]'
                    }`}
                  >
                    {nuzulSuperReady ? 'SP [U]' : `${hud.nuzulMeter}%`}
                  </span>
                </div>
              </div>

              {/* Center: Round Win Ruby Sockets OR Endless Wave Counter + Timer */}
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
                {isEndless ? (
                  <div className="flex flex-col items-center">
                    <span
                      data-testid="round-timer"
                      className={`font-arcade text-stroke-heavy min-w-[2.4rem] text-center text-xl leading-none tabular-nums sm:min-w-[3.2rem] sm:text-3xl ${
                        hud.timer <= 15 ? 'text-[#ff4d4d]' : 'text-[#ff9c2a]'
                      }`}
                    >
                      {String(hud.timer).padStart(2, '0')}
                    </span>
                    <span className="font-arcade mt-0.5 border-2 border-[#f4e6c8]/85 bg-[#14182b] px-1.5 py-0.5 text-[8px] leading-none text-[#ffd43b] tabular-nums shadow-[0_2px_0_#0a0c16] sm:text-[9px]">
                      {hud.endlessDefeated} KO
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex gap-1">
                      {Array.from({ length: ROUNDS_TO_WIN }).map((_, idx) => {
                        const won = idx < hud.nuzulRounds;
                        return (
                          <div
                            key={`p1-r-${idx}`}
                            aria-label={won ? `Ronde dimenangkan ${playerProfile.name}` : 'Ronde belum dimenangkan'}
                            className={`h-3.5 w-3.5 rounded-full border-2 border-[#f4e6c8] shadow-[0_2px_0_#14182b] sm:h-4 sm:w-4 ${
                              won ? 'bg-[#ffd43b]' : 'bg-[#7d1f26]'
                            }`}
                          />
                        );
                      })}
                    </div>

                    <span
                      data-testid="round-timer"
                      className={`font-arcade text-stroke-heavy min-w-[2.4rem] text-center text-xl leading-none tabular-nums sm:min-w-[3.2rem] sm:text-3xl ${
                        hud.timer <= 15 ? 'text-[#ff4d4d]' : 'text-[#ff9c2a]'
                      }`}
                    >
                      {String(hud.timer).padStart(2, '0')}
                    </span>

                    <div className="flex gap-1">
                      {Array.from({ length: ROUNDS_TO_WIN }).map((_, idx) => {
                        const won = idx < hud.jakiRounds;
                        return (
                          <div
                            key={`p2-r-${idx}`}
                            aria-label={won ? 'Ronde dimenangkan Jaki' : 'Ronde belum dimenangkan'}
                            className={`h-3.5 w-3.5 rounded-full border-2 border-[#f4e6c8] shadow-[0_2px_0_#14182b] sm:h-4 sm:w-4 ${
                              won ? 'bg-[#ff334b]' : 'bg-[#7d1f26]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Right: Jaki Name + Shadow Meter */}
              <div className="flex w-[40%] flex-col items-end gap-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-arcade text-stroke-dark hidden text-[9px] text-[#f4e6c8] tabular-nums sm:inline">
                    {hud.jakiHp}/{hud.jakiMaxHp}
                  </span>
                  <span className="font-arcade text-stroke-dark text-[11px] tracking-wider text-[#e09f5c] sm:text-sm">
                    {isEndless ? `JAKI #${hud.endlessWave}` : 'JAKI'}
                  </span>
                </div>
                <div className="flex w-full items-center justify-end gap-1.5">
                  <span
                    className={`font-arcade text-stroke-dark shrink-0 text-[8px] sm:text-[9px] ${
                      hud.jakiTelegraph ? 'text-[#ff4d4d]' : 'text-[#d9a6a6]'
                    }`}
                  >
                    {hud.jakiTelegraph ? 'AWAS!' : `${hud.jakiMeter}%`}
                  </span>
                  <div className="relative h-2.5 w-full max-w-[180px] overflow-hidden border-2 border-[#14182b] bg-[#1a1f36] shadow-[0_2px_0_rgba(20,24,43,0.8)]">
                    <div
                      className="ml-auto h-full bg-[#c92a2a] transition-none"
                      style={{ width: `${hud.jakiMeter}%` }}
                    />
                    <div className="absolute inset-y-0 left-1/2 w-[2px] bg-[#14182b]" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Jaki Portrait Box */}
          <div className="shrink-0 border-[3px] border-[#f4e6c8] bg-[#14182b] shadow-[0_0_0_2px_#14182b]">
            <img
              src={jakiPortrait}
              alt="Jaki"
              className="pixelated block h-11 w-11 sm:h-14 sm:w-14"
            />
          </div>
        </div>

        {/* Dynamic Combo Counter & Last Move Name */}
        <div className="mt-2 flex items-start justify-between px-1 sm:px-2">
          <div className="flex flex-col items-start gap-1">
            {hud.nuzulCombo >= 2 && (
              <div className="animate-announce flex flex-col items-start">
                <span className="font-arcade text-stroke-heavy text-lg leading-none text-[#ffd43b] tabular-nums sm:text-2xl">
                  {hud.nuzulCombo} HIT
                </span>
                <span className="font-arcade text-stroke-dark text-[9px] text-[#f4e6c8] tabular-nums sm:text-[10px]">
                  {hud.nuzulComboDamage} DMG
                </span>
              </div>
            )}
            {hud.lastMoveName && (
              <span className="font-arcade text-stroke-dark text-[9px] text-[#ffe8a3] sm:text-[10px]">
                {hud.lastMoveName}
              </span>
            )}
          </div>

          {hud.jakiCombo >= 2 && (
            <div className="animate-announce flex flex-col items-end">
              <span className="font-arcade text-stroke-heavy text-lg leading-none text-[#ff4d4d] tabular-nums sm:text-2xl">
                {hud.jakiCombo} HIT
              </span>
            </div>
          )}
        </div>
      </div>

      {/* === CENTER ANNOUNCEMENT === */}
      {hud.announcement && (
        <div className="pointer-events-none fixed inset-x-0 top-[26%] z-30 flex flex-col items-center justify-center gap-1 px-4 text-center sm:top-[28%]">
          <div
            key={hud.announcement}
            className="animate-announce font-arcade text-stroke-heavy text-2xl tracking-wider text-[#ffd43b] sm:text-5xl md:text-6xl"
          >
            {hud.announcement}
          </div>
          {hud.announcementSub && (
            <div className="font-arcade text-stroke-dark text-xs tracking-wide text-[#f4e6c8] sm:text-base">
              {hud.announcementSub}
            </div>
          )}
        </div>
      )}

      {/* === BOTTOM SAFE HINT (Desktop only when touch controls hidden) === */}
      {!showTouchControls && (
        <div className="mx-auto mb-0.5 hidden text-center sm:block">
          <span className="font-pixel text-stroke-dark text-[11px] tracking-wide text-[#f4e6c8]/90">
            A/D Gerak · W Lompat · S Jongkok · G Tangkis · J Pukul · K Tendang · L Jurus · U Super · Shift Dash
          </span>
        </div>
      )}
    </div>
  );
}
