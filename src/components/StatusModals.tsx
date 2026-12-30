import { CHARACTERS, DIFFICULTIES, DIFFICULTY_ORDER } from '../game/moves';
import type { DifficultyId, MatchStats } from '../game/types';

interface PauseModalProps {
  open: boolean;
  onResume: () => void;
  onRestart: () => void;
  onOpenMoveList: () => void;
  onTitle: () => void;
}

export function PauseModal({
  open,
  onResume,
  onRestart,
  onOpenMoveList,
  onTitle,
}: PauseModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Permainan dijeda"
    >
      <div className="arcade-panel w-full max-w-sm p-5 text-center text-[#f4e6c8]">
        <h2 className="font-arcade text-stroke-heavy text-2xl text-[#ffd43b]">
          JEDA
        </h2>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="arcade-btn w-full bg-[#ffd43b] py-3 font-arcade text-xs text-[#14182b]"
          >
            LANJUTKAN
          </button>
          <button
            type="button"
            onClick={onOpenMoveList}
            className="arcade-btn w-full bg-[#2e6aa8] py-2.5 font-arcade text-[11px] text-white"
          >
            DAFTAR JURUS
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="arcade-btn w-full bg-[#e86a17] py-2.5 font-arcade text-[11px] text-white"
          >
            ULANGI PERTARUNGAN
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="arcade-btn w-full bg-[#39426a] py-2.5 font-arcade text-[11px] text-[#f4e6c8]"
          >
            MENU UTAMA
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  stats: MatchStats | null;
  onRematch: (difficulty: DifficultyId) => void;
  onTitle: () => void;
}

export function GameOverModal({ stats, onRematch, onTitle }: GameOverModalProps) {
  if (!stats) return null;

  const isEndless = stats.mode === 'endless';
  const playerName = CHARACTERS[stats.playerCharacter].name;
  const won = stats.winner === 'nuzul';
  const curIdx = DIFFICULTY_ORDER.indexOf(stats.difficulty);
  const nextDiff: DifficultyId | null =
    !isEndless && won && curIdx >= 0 && curIdx < DIFFICULTY_ORDER.length - 1
      ? DIFFICULTY_ORDER[curIdx + 1]
      : null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEndless ? 'Akhir Mode Endless' : won ? `Kemenangan ${playerName}` : `Kekalahan ${playerName}`}
    >
      <div className="arcade-panel w-full max-w-md p-5 text-center text-[#f4e6c8]">
        <h2
          className={`font-arcade text-stroke-heavy text-2xl sm:text-3xl ${
            isEndless
              ? stats.endlessDefeated > 0
                ? 'text-[#ffd43b]'
                : 'text-[#ff4d4d]'
              : won
                ? 'text-[#ffd43b]'
                : 'text-[#ff4d4d]'
          }`}
        >
          {isEndless ? 'ENDLESS SELESAI' : won ? 'MENANG!' : 'KALAH'}
        </h2>
        <p className="font-pixel mt-1 text-xs text-[#e0d4b8]">
          {isEndless
            ? `${playerName} bertahan hingga Gelombang ${stats.endlessWave} (${stats.endlessDefeated} Jaki tumbang)`
            : won
              ? `${playerName} menumbangkan Jaki (${DIFFICULTIES[stats.difficulty].label})`
              : `Jaki (${DIFFICULTIES[stats.difficulty].label}) terlalu kuat`}
        </p>

        {/* Stats Grid */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-2 border-[#39426a] bg-[#14182b] p-3">
          {isEndless ? (
            <>
              <div>
                <div className="font-pixel text-[9px] text-[#b9b4c9]">GELOMBANG</div>
                <div className="font-arcade mt-1 text-xs text-[#ffd43b] tabular-nums sm:text-sm">
                  {stats.endlessWave}
                </div>
                {stats.isNewEndlessBest && (
                  <div className="font-pixel mt-0.5 text-[9px] text-[#ff9c2a]">REKOR!</div>
                )}
              </div>
              <div>
                <div className="font-pixel text-[9px] text-[#b9b4c9]">JAKI KALAH</div>
                <div className="font-arcade mt-1 text-xs text-white tabular-nums sm:text-sm">
                  {stats.endlessDefeated}
                </div>
              </div>
              <div>
                <div className="font-pixel text-[9px] text-[#b9b4c9]">SKOR</div>
                <div className="font-arcade mt-1 text-xs text-[#ffd43b] tabular-nums sm:text-sm">
                  {stats.score}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="font-pixel text-[9px] text-[#b9b4c9]">SKOR</div>
                <div className="font-arcade mt-1 text-xs text-[#ffd43b] tabular-nums sm:text-sm">
                  {stats.score}
                </div>
                {stats.isNewBest && (
                  <div className="font-pixel mt-0.5 text-[9px] text-[#ff9c2a]">REKOR!</div>
                )}
              </div>
              <div>
                <div className="font-pixel text-[9px] text-[#b9b4c9]">KOMBO</div>
                <div className="font-arcade mt-1 text-xs text-white tabular-nums sm:text-sm">
                  {stats.maxCombo}x
                </div>
              </div>
              <div>
                <div className="font-pixel text-[9px] text-[#b9b4c9]">
                  {won ? 'WAKTU' : 'SISA JAKI'}
                </div>
                <div className="font-arcade mt-1 text-xs text-white tabular-nums sm:text-sm">
                  {won ? `${Math.round(stats.elapsedSeconds)}d` : `${stats.jakiHpRemaining} HP`}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="font-pixel mt-2 text-[11px] text-[#c8bfa8] tabular-nums">
          {isEndless
            ? `Rekor Gelombang: ${stats.bestEndlessWave} · Kombo Terbaik: ${stats.maxCombo}x`
            : `Rekor Terbaik: ${stats.bestScore} · Ronde: ${stats.roundsWon}-${stats.jakiRoundsWon}`}
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {nextDiff && (
            <button
              type="button"
              data-start="true"
              onClick={() => onRematch(nextDiff)}
              className="arcade-btn w-full bg-[#ffd43b] py-3 font-arcade text-[11px] text-[#14182b]"
            >
              LAWAN {DIFFICULTIES[nextDiff].label}
            </button>
          )}
          <button
            type="button"
            data-start={nextDiff ? undefined : 'true'}
            onClick={() => onRematch(stats.difficulty)}
            className={`arcade-btn w-full py-3 font-arcade text-[11px] ${
              nextDiff ? 'bg-[#d92626] text-white' : 'bg-[#ffd43b] text-[#14182b]'
            }`}
          >
            MAIN LAGI
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="arcade-btn w-full bg-[#39426a] py-2.5 font-arcade text-[11px] text-[#f4e6c8]"
          >
            MENU UTAMA
          </button>
        </div>
      </div>
    </div>
  );
}
