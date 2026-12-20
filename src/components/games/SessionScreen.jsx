"use client";
import { useEffect, useState } from "react";
import { sessionTotals, rankPlayers, leadingPlayers, reachedEnd, scoringLabel } from "@/lib/games";
import { FullScreen, Section, PRIMARY, INK, ACCENT, CARD, LABEL } from "@/components/games/ui";

function ScoreInput({ value, onChange }) {
  function bump(d) {
    const n = parseInt(value, 10);
    onChange(String((Number.isFinite(n) ? n : 0) + d));
  }
  return (
    <div className="flex items-center bg-white rounded-2xl h-12 overflow-hidden">
      <button onClick={() => bump(-1)} className="w-11 h-full text-[20px] text-black/50 active:bg-black/5" aria-label="Minus one">−</button>
      <input
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d-]/g, ""))}
        placeholder="0"
        className="w-16 text-center bg-transparent text-[18px] font-semibold tabular-nums outline-none placeholder:text-black/25"
      />
      <button onClick={() => bump(1)} className="w-11 h-full text-[20px] text-black/50 active:bg-black/5" aria-label="Plus one">+</button>
    </div>
  );
}

// A game being played: running scoreboard, round entry, then pick the winner
export default function SessionScreen({ open, session, game, nameOf, onAddRound, onUndoRound, onFinish, onDiscard, onClose }) {
  const [draft, setDraft] = useState({});
  const [finishing, setFinishing] = useState(false);
  const [winners, setWinners] = useState([]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const sessionId = session?.id;
  useEffect(() => {
    setDraft({});
    setFinishing(false);
    setWinners([]);
    setConfirmDiscard(false);
  }, [open, sessionId]);

  if (!session) return <FullScreen open={false} title="" onClose={onClose} />;

  const scored = session.scoring !== "winloss";
  const countdown = session.scoring === "countdown";
  const totals = sessionTotals(session);
  const ranked = rankPlayers(session);
  const leaders = leadingPlayers(session);
  const rounds = session.rounds || [];
  const decided = reachedEnd(session);
  const pickingWinner = !scored || finishing;

  function addRound() {
    const round = {};
    session.playerIds.forEach(p => {
      let v = parseInt(draft[p], 10) || 0;
      // Darts-style bust: a score that would take you below zero doesn't count
      if (countdown && totals[p] - v < 0) v = 0;
      round[p] = v;
    });
    onAddRound(round);
    setDraft({});
  }

  function startFinish() {
    setWinners(leaders);
    setFinishing(true);
  }

  const toggleWinner = (p) => setWinners(w => (w.includes(p) ? w.filter(x => x !== p) : [...w, p]));

  const footer = pickingWinner ? (
    <button onClick={() => onFinish(winners)} disabled={!winners.length} className={PRIMARY}>
      {winners.length > 1 ? "Save as a tie" : "Save result"}
    </button>
  ) : (
    <button onClick={startFinish} disabled={!rounds.length} className={PRIMARY} style={decided ? { background: ACCENT } : undefined}>
      {decided ? `${nameOf(leaders[0])} wins · Finish game` : "Finish game"}
    </button>
  );

  return (
    <FullScreen
      open={open}
      title={game?.name || "Game"}
      subtitle={scored ? `${scoringLabel(session.scoring)}${countdown ? ` from ${session.startingScore}` : ""}${session.target ? ` · play to ${session.target}` : ""} · Round ${rounds.length + 1}` : "Win / lose"}
      onClose={onClose}
      footer={footer}
    >
      {/* Scoreboard */}
      {scored && (
        <div className={`${CARD} p-2 mb-6`}>
          {ranked.map((p, i) => {
            const leading = leaders.includes(p);
            return (
              <div key={p} className={`flex items-center gap-3 px-3 h-14 ${i > 0 ? "border-t border-black/[0.06]" : ""}`}>
                <span className="w-5 text-[13px] text-black/40 tabular-nums">{i + 1}</span>
                <span className="flex-1 text-[16px] font-semibold truncate">{nameOf(p)}</span>
                {leading && <span className="text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: ACCENT }}>{countdown && totals[p] <= 0 ? "Out" : "Leading"}</span>}
                <span className="text-[26px] font-bold tracking-[-0.04em] tabular-nums" style={leading ? { color: ACCENT } : undefined}>{totals[p]}</span>
              </div>
            );
          })}
        </div>
      )}

      {pickingWinner ? (
        <Section title="Who won?" hint="Pick more than one for a tie">
          <div className="flex flex-col gap-2">
            {(scored ? ranked : session.playerIds).map(p => {
              const on = winners.includes(p);
              return (
                <button
                  key={p}
                  onClick={() => toggleWinner(p)}
                  className="h-14 rounded-[18px] px-4 flex items-center justify-between text-[16px] font-semibold"
                  style={on ? { background: INK, color: "#fff" } : { background: "#F5F5F5", color: INK }}
                >
                  <span className="truncate">{nameOf(p)}</span>
                  {on ? <span aria-hidden>🏆</span> : scored && <span className="text-black/40 tabular-nums">{totals[p]}</span>}
                </button>
              );
            })}
          </div>
          {scored && (
            <button onClick={() => setFinishing(false)} className="w-full h-10 mt-3 text-[14px] font-medium text-black/50">
              Back to scoring
            </button>
          )}
        </Section>
      ) : (
        <>
          <Section title={`Round ${rounds.length + 1}`} hint={countdown ? "Points scored this turn" : "Points this round"}>
            <div className={`${CARD} p-2`}>
              {session.playerIds.map((p, i) => {
                const v = parseInt(draft[p], 10) || 0;
                const bust = countdown && totals[p] - v < 0;
                return (
                  <div key={p} className={`flex items-center gap-3 px-2 py-2 ${i > 0 ? "border-t border-black/[0.06]" : ""}`}>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold truncate">{nameOf(p)}</span>
                      {countdown && (
                        <span className={`block text-[12px] ${bust ? "text-[#E5484D]" : "text-black/45"}`}>
                          {bust ? "Bust, won't count" : `${totals[p] - v} left`}
                        </span>
                      )}
                    </span>
                    <ScoreInput value={draft[p] ?? ""} onChange={(val) => setDraft(d => ({ ...d, [p]: val }))} />
                  </div>
                );
              })}
            </div>
            <button onClick={addRound} className="w-full h-12 mt-3 rounded-[18px] bg-white border border-black/15 text-[15px] font-semibold">
              Add round
            </button>
          </Section>

          {rounds.length > 0 && (
            <Section title="Rounds" hint={<button onClick={onUndoRound} className="text-[13px] font-medium text-black/55">Undo last</button>}>
              <div className={`${CARD} p-3 overflow-x-auto`}>
                <table className="w-full text-[14px] tabular-nums">
                  <thead>
                    <tr className={LABEL}>
                      <th className="text-left font-semibold pb-2 pr-2">#</th>
                      {session.playerIds.map(p => <th key={p} className="text-right font-semibold pb-2 px-1 truncate max-w-[80px]">{nameOf(p)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rounds.map((r, i) => (
                      <tr key={i} className="border-t border-black/[0.06]">
                        <td className="py-1.5 pr-2 text-black/40">{i + 1}</td>
                        {session.playerIds.map(p => <td key={p} className="py-1.5 px-1 text-right">{r[p] ?? 0}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          )}
        </>
      )}

      {confirmDiscard ? (
        <div className="flex gap-2">
          <button onClick={() => setConfirmDiscard(false)} className="flex-1 h-12 rounded-[16px] bg-[#F5F5F5] text-[15px] font-semibold">Keep playing</button>
          <button onClick={onDiscard} className="flex-1 h-12 rounded-[16px] bg-[#E5484D] text-white text-[15px] font-semibold">Discard game</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDiscard(true)} className="w-full h-10 text-[14px] font-medium text-black/40">
          Discard this game
        </button>
      )}
    </FullScreen>
  );
}
