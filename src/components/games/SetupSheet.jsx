"use client";
import { useEffect, useMemo, useState } from "react";
import { FullScreen, Section, CountStepper, PRIMARY, INK } from "@/components/games/ui";

// Choose who's playing before a game starts. Known players come first, most
// recently played first; new names are added to the shared player list on start.
export default function SetupSheet({ open, game, book, onStart, onClose }) {
  const [count, setCount] = useState(2);
  const [picked, setPicked] = useState([]); // [{ id } | { name } for new players]
  const [newName, setNewName] = useState("");

  // Players by how recently they played, then the rest
  const known = useMemo(() => {
    const lastPlayed = {};
    book.sessions.forEach(s => s.playerIds.forEach(p => {
      const when = s.finishedAt || s.startedAt || 0;
      if (!lastPlayed[p] || when > lastPlayed[p]) lastPlayed[p] = when;
    }));
    return [...book.players].sort((a, b) => (lastPlayed[b.id] || 0) - (lastPlayed[a.id] || 0) || a.name.localeCompare(b.name));
  }, [book]);

  // Start with the people from the last game of this kind
  useEffect(() => {
    if (!open || !game) return;
    const last = [...book.sessions].filter(s => s.gameId === game.id).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))[0];
    const n = game.playerCount || 2;
    setCount(n);
    setPicked(last ? last.playerIds.slice(0, n).filter(id => book.players.some(p => p.id === id)).map(id => ({ id })) : []);
    setNewName("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, game]);

  const isPicked = (id) => picked.some(p => p.id === id);
  const full = picked.length >= count;

  function toggle(id) {
    if (isPicked(id)) setPicked(picked.filter(p => p.id !== id));
    else if (!full) setPicked([...picked, { id }]);
  }

  function addNew() {
    const name = newName.trim();
    if (!name || full) return;
    const existing = book.players.find(p => p.name.toLowerCase() === name.toLowerCase());
    if (existing) { if (!isPicked(existing.id)) setPicked([...picked, { id: existing.id }]); }
    else if (!picked.some(p => p.name?.toLowerCase() === name.toLowerCase())) setPicked([...picked, { name }]);
    setNewName("");
  }

  function changeCount(n) {
    setCount(n);
    if (picked.length > n) setPicked(picked.slice(0, n));
  }

  const nameOf = (p) => p.name || book.players.find(x => x.id === p.id)?.name || "";

  return (
    <FullScreen
      open={open}
      title={game?.name || ""}
      subtitle="Who's playing?"
      onClose={onClose}
      footer={
        <button onClick={() => onStart(picked)} disabled={picked.length !== count} className={PRIMARY}>
          {picked.length === count ? "Start game" : `Pick ${count - picked.length} more`}
        </button>
      }
    >
      <Section title="Number of players">
        <CountStepper value={count} min={1} max={12} onChange={changeCount} />
      </Section>

      <Section title="Players" hint={`${picked.length} of ${count}`}>
        {/* Seats */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          {Array.from({ length: count }).map((_, i) => {
            const p = picked[i];
            return (
              <div
                key={i}
                className="h-12 rounded-[16px] px-3 flex items-center gap-2 text-[15px] font-medium"
                style={p ? { background: INK, color: "#fff" } : { border: "1.5px dashed rgba(0,0,0,0.15)", color: "rgba(0,0,0,0.35)" }}
              >
                <span className="text-[12px] opacity-60 tabular-nums">{i + 1}</span>
                <span className="flex-1 truncate">{p ? nameOf(p) : "Empty seat"}</span>
                {p && (
                  <button onClick={() => setPicked(picked.filter((_, j) => j !== i))} aria-label={`Remove ${nameOf(p)}`} className="w-6 h-6 flex items-center justify-center opacity-60">
                    <svg width="10" height="10" viewBox="0 0 14 14" stroke="#fff" strokeWidth="2" strokeLinecap="round"><path d="M2 2l10 10M12 2L2 12" /></svg>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex gap-2 mb-4">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addNew()}
            placeholder={full ? "All seats taken" : "Add a name"}
            disabled={full}
            className="flex-1 min-w-0 h-12 rounded-[16px] bg-[#F5F5F5] px-4 text-[15px] outline-none placeholder:text-black/35 disabled:opacity-50"
          />
          <button onClick={addNew} disabled={!newName.trim() || full} className="h-12 px-5 rounded-[16px] bg-[#111] text-white text-[15px] font-semibold disabled:opacity-30">
            Add
          </button>
        </div>

        {known.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {known.map(p => {
              const on = isPicked(p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => toggle(p.id)}
                  disabled={!on && full}
                  className="h-10 px-4 rounded-full text-[14px] font-medium disabled:opacity-35"
                  style={on ? { background: INK, color: "#fff" } : { background: "#F5F5F5", color: INK }}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        )}
      </Section>
    </FullScreen>
  );
}
