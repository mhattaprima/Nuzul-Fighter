import type { PointerEvent as ReactPointerEvent } from 'react';
import type { InputState } from '../game/types';

interface MobileControlsProps {
  visible: boolean;
  superReady: boolean;
  onInputChange: (key: keyof InputState, pressed: boolean) => void;
}

interface TouchBtnProps {
  label: string;
  subLabel?: string;
  ariaLabel: string;
  inputKey: keyof InputState;
  onInputChange: (key: keyof InputState, pressed: boolean) => void;
  className?: string;
}

function ArcadeTouchButton({
  label,
  subLabel,
  ariaLabel,
  inputKey,
  onInputChange,
  className = '',
}: TouchBtnProps) {
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onInputChange(inputKey, true);
  };
  const up = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    onInputChange(inputKey, false);
  };

  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={ariaLabel}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-btn arcade-btn flex flex-col items-center justify-center rounded-md select-none ${className}`}
    >
      <span className="font-arcade text-[11px] leading-none sm:text-xs">{label}</span>
      {subLabel && (
        <span className="font-pixel mt-0.5 text-[9px] leading-none opacity-90">{subLabel}</span>
      )}
    </button>
  );
}

export function MobileControls({ visible, superReady, onInputChange }: MobileControlsProps) {
  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-4"
      aria-label="Kontrol layar sentuh"
    >
      {/* Left Cluster: D-Pad Movement */}
      <div className="pointer-events-auto grid grid-cols-3 gap-1.5 opacity-90">
        <div />
        <ArcadeTouchButton
          label="▲"
          ariaLabel="Lompat"
          inputKey="up"
          onInputChange={onInputChange}
          className="h-12 w-12 bg-[#232945]/90 text-[#f4e6c8] sm:h-13 sm:w-13"
        />
        <div />

        <ArcadeTouchButton
          label="◀"
          ariaLabel="Mundur atau kiri"
          inputKey="left"
          onInputChange={onInputChange}
          className="h-12 w-12 bg-[#232945]/90 text-[#f4e6c8] sm:h-13 sm:w-13"
        />
        <ArcadeTouchButton
          label="▼"
          ariaLabel="Jongkok"
          inputKey="down"
          onInputChange={onInputChange}
          className="h-12 w-12 bg-[#232945]/90 text-[#f4e6c8] sm:h-13 sm:w-13"
        />
        <ArcadeTouchButton
          label="▶"
          ariaLabel="Maju atau kanan"
          inputKey="right"
          onInputChange={onInputChange}
          className="h-12 w-12 bg-[#232945]/90 text-[#f4e6c8] sm:h-13 sm:w-13"
        />
      </div>

      {/* Right Cluster: Combat Buttons (Guard, Dash, Punch, Kick, Jurus, Super) */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5 opacity-95">
        <div className="flex gap-1.5">
          <ArcadeTouchButton
            label="TGS"
            subLabel="Tangkis"
            ariaLabel="Tangkis serangan"
            inputKey="guard"
            onInputChange={onInputChange}
            className="h-12 w-14 bg-[#2e6aa8]/90 text-[#ffffff] sm:h-12 sm:w-16"
          />
          <ArcadeTouchButton
            label="SP"
            subLabel="Super"
            ariaLabel="Jurus super Amukan Nusantara"
            inputKey="superArt"
            onInputChange={onInputChange}
            className={`h-12 w-14 sm:h-12 sm:w-16 ${
              superReady
                ? 'bg-[#ffd43b] text-[#14182b]'
                : 'bg-[#4f4938]/85 text-[#c8bfa8]'
            }`}
          />
        </div>
        <div className="flex gap-1.5">
          <ArcadeTouchButton
            label="PKL"
            subLabel="Pukul"
            ariaLabel="Pukul"
            inputKey="punch"
            onInputChange={onInputChange}
            className="h-13 w-14 bg-[#d92626]/95 text-[#ffffff] sm:h-14 sm:w-16"
          />
          <ArcadeTouchButton
            label="TND"
            subLabel="Tendang"
            ariaLabel="Tendang"
            inputKey="kick"
            onInputChange={onInputChange}
            className="h-13 w-14 bg-[#e86a17]/95 text-[#ffffff] sm:h-14 sm:w-16"
          />
          <ArcadeTouchButton
            label="JRS"
            subLabel="Jurus"
            ariaLabel="Jurus spesial"
            inputKey="special"
            onInputChange={onInputChange}
            className="h-13 w-14 bg-[#b8225a]/95 text-[#ffffff] sm:h-14 sm:w-16"
          />
        </div>
      </div>
    </div>
  );
}
