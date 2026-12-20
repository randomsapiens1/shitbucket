"use client";
import { useEffect, useState } from "react";
import { GAME_TYPES, SCORING } from "@/lib/games";
import { FullScreen, Section, Pills, CountStepper, PRIMARY } from "@/components/games/ui";

// Create or edit a game: name, type, scoring system and the usual number of players
export default function GameSheet({ open, game, onSave, onDelete, onClose }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("board");
  const [scoring, setScoring] = useState("winloss");
  const [playerCount, setPlayerCount] = useState(2);
  const [startingScore, setStartingScore] = useState("501");
  const [target, setTarget] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(game?.name || "");
    setType(game?.type || "board");
    setScoring(game?.scoring || "winloss");
    setPlayerCount(game?.playerCount || 2);
    setStartingScore(String(game?.startingScore || 501));
    setTarget(game?.target ? String(game.target) : "");
    setConfirmDelete(false);
  }, [open, game]);

  const start = parseInt(startingScore, 10);
  const valid = name.trim() && (scoring !== "countdown" || start > 0);

  function save() {
    if (!valid) return;
    const t = parseInt(target, 10);
    onSave({
      name: name.trim(),
      type,
      scoring,
      playerCount,
      startingScore: scoring === "countdown" ? start : null,
      target: scoring === "highest" && t > 0 ? t : null,
    });
  }

  return (
    <FullScreen
      open={open}
      title={game ? "Edit game" : "New game"}
      onClose={onClose}
      footer={
        <button onClick={save} disabled={!valid} className={PRIMARY}>
          {game ? "Save changes" : "Add game"}
        </button>
      }
    >
      <Section title="Name">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Catan, Uno, Darts…"
          className="w-full h-14 rounded-[18px] bg-[#F5F5F5] px-4 text-[18px] font-semibold outline-none placeholder:text-black/30 placeholder:font-normal"
        />
      </Section>

      <Section title="Type">
        <Pills options={GAME_TYPES} value={type} onChange={(v) => v && setType(v)} />
      </Section>

      <Section title="Scoring">
        <div className="flex flex-col gap-2">
          {SCORING.map(s => {
            const on = scoring === s.key;
            return (
              <button
                key={s.key}
                onClick={() => setScoring(s.key)}
                className="w-full text-left rounded-[18px] px-4 py-3 flex items-center gap-3 transition-colors"
                style={on ? { background: "#111", color: "#fff" } : { background: "#F5F5F5", color: "#111" }}
              >
                <span className="flex-1">
                  <span className="block text-[16px] font-semibold">{s.label}</span>
                  <span className={`block text-[13px] mt-0.5 ${on ? "text-white/60" : "text-black/50"}`}>{s.hint}</span>
                </span>
                <span
                  className="w-5 h-5 rounded-full shrink-0"
                  style={on ? { border: "6px solid #fff" } : { border: "1.5px solid rgba(0,0,0,0.2)" }}
                />
              </button>
            );
          })}
        </div>

        {scoring === "countdown" && (
          <label className="mt-3 flex items-center justify-between rounded-[18px] bg-[#F5F5F5] px-4 h-14">
            <span className="text-[15px]">Start from</span>
            <input
              inputMode="numeric"
              value={startingScore}
              onChange={(e) => setStartingScore(e.target.value.replace(/\D/g, ""))}
              className="w-24 text-right bg-transparent text-[18px] font-semibold outline-none"
            />
          </label>
        )}
        {scoring === "highest" && (
          <label className="mt-3 flex items-center justify-between rounded-[18px] bg-[#F5F5F5] px-4 h-14">
            <span className="text-[15px]">Play to <span className="text-black/40">(optional)</span></span>
            <input
              inputMode="numeric"
              value={target}
              placeholder="—"
              onChange={(e) => setTarget(e.target.value.replace(/\D/g, ""))}
              className="w-24 text-right bg-transparent text-[18px] font-semibold outline-none placeholder:text-black/30"
            />
          </label>
        )}
      </Section>

      <Section title="Players" hint="Usual number, change it each game">
        <CountStepper value={playerCount} min={1} max={12} onChange={setPlayerCount} />
      </Section>

      {game && (
        confirmDelete ? (
          <div className="mt-2">
            <p className="text-[14px] mb-3">Delete {game.name} and every result recorded for it?</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(false)} className="flex-1 h-12 rounded-[16px] bg-[#F5F5F5] text-[15px] font-semibold">Keep it</button>
              <button onClick={onDelete} className="flex-1 h-12 rounded-[16px] bg-[#E5484D] text-white text-[15px] font-semibold">Delete game</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setConfirmDelete(true)} className="w-full h-10 text-[14px] font-medium text-[#E5484D]">
            Delete game
          </button>
        )
      )}
    </FullScreen>
  );
}
