import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CHARACTERS, CHARACTER_ORDER, MOVES } from '../game/moves';
import type { PlayerCharacterId } from '../game/types';

interface MoveListModalProps {
  open: boolean;
  character: PlayerCharacterId;
  onClose: () => void;
}

export function MoveListModal({ open, character, onClose }: MoveListModalProps) {
  const [tab, setTab] = useState<PlayerCharacterId>(character);

  useEffect(() => {
    if (open) setTab(character);
  }, [open, character]);

  if (!open) return null;

  const profile = CHARACTERS[tab];
  const moveDefs = profile.moveList.map((id) => MOVES[id]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Daftar Jurus dan Kombo ${profile.name}`}
    >
      <div className="arcade-panel flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden text-[#f4e6c8]">
        <div className="flex items-center justify-between border-b-[3px] border-[#f4e6c8]/25 bg-[#14182b] px-4 py-3">
          <div>
            <h2 className="font-arcade text-stroke-dark text-sm text-[#ffd43b] sm:text-base">
              DAFTAR JURUS {profile.name}
            </h2>
            <p className="font-pixel mt-0.5 text-[10px] text-[#c8bfa8]">
              {profile.title} · {profile.styleTag}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup daftar jurus"
            className="arcade-btn flex h-8 w-8 items-center justify-center bg-[#d92626] text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Character Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b-2 border-[#39426a] bg-[#1a2038] px-4 py-2">
          {CHARACTER_ORDER.map((id) => {
            const p = CHARACTERS[id];
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`arcade-btn px-2.5 py-1 font-arcade text-[9px] ${
                  active ? 'bg-[#ffd43b] text-[#14182b]' : 'bg-[#2a3152] text-[#f4e6c8]'
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>

        <div className="overflow-y-auto p-4 space-y-5">
          {/* Combo Recipes */}
          <section>
            <h3 className="font-arcade mb-2 text-[11px] text-[#ffba42]">
              KOMBO ANDALAN
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {profile.comboRecipes.map((c) => (
                <div
                  key={c.title}
                  className="border-2 border-[#39426a] bg-[#14182b] p-2.5"
                >
                  <div className="font-pixel text-xs font-bold text-[#ffd43b]">
                    {c.title}
                  </div>
                  <div className="font-arcade mt-1 text-[10px] text-[#ffffff]">
                    PC: {c.keys}
                  </div>
                  <div className="font-pixel mt-0.5 text-[10px] text-[#98c5ff]">
                    HP: {c.mobile}
                  </div>
                  <div className="font-pixel mt-1 text-[10px] text-[#c8bfa8]">
                    {c.note}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* All Special & Basic Moves */}
          <section>
            <h3 className="font-arcade mb-2 text-[11px] text-[#ffba42]">
              GERAKAN &amp; JURUS SPESIAL
            </h3>
            <div className="divide-y divide-[#39426a]/70 border-2 border-[#39426a] bg-[#14182b]">
              {moveDefs.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-1 px-3 py-2 sm:flex-row sm:items-center"
                >
                  <div>
                    <span
                      className={`font-pixel text-xs font-bold ${
                        m.isSpecial ? 'text-[#ff9c2a]' : 'text-[#f4e6c8]'
                      }`}
                    >
                      {m.name}
                    </span>
                    <p className="font-pixel text-[10px] text-[#b9b4c9]">
                      {m.description}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-arcade text-[9px]">
                    <span className="text-[#ffd43b]">{m.pcKey}</span>
                    <span className="text-[#5e6894]">/</span>
                    <span className="text-[#98c5ff]">{m.mobileKey}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <p className="font-pixel text-[10px] text-[#b9b4c9]">
            Tips: Tahan arah mundur atau tombol G (TGS) untuk menangkis serangan Jaki. Gunakan Dash (Shift atau ketuk dua kali A/D) untuk menghindar cepat.
          </p>
        </div>

        <div className="flex justify-end border-t-[3px] border-[#f4e6c8]/20 bg-[#14182b] px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="arcade-btn bg-[#ffd43b] px-5 py-2 font-arcade text-[10px] text-[#14182b]"
          >
            TUTUP
          </button>
        </div>
      </div>
    </div>
  );
}
