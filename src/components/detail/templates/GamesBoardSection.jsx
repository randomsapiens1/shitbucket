"use client";
import { useState, useMemo } from "react";
import Section from "@/components/ui/Section";
import { genId, timeAgo } from "@/lib/utils";

const SCORE_STEPS = [-5, -1, 1, 5];

function emptyBoard(data) {
  return {
    players: data?.players || [],
    matches: data?.matches || [],
  };
}

export default function GamesBoardSection({ idea, onUpdate }) {
  const board = useMemo(() => emptyBoard(idea.template_data), [idea.template_data]);
  const { players, matches } = board;

  const [newPlayer, setNewPlayer] = useState("");
  const [matchName, setMatchName] = useState("");
  const [startingScore, setStartingScore] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [pickingWinner, setPickingWinner] = useState(false);
  const [customDelta, setCustomDelta] = useState({});

  const activeMatch = matches.find(m => !m.finishedAt) || null;
  const history = [...matches].filter(m => m.finishedAt).sort((a, b) => b.finishedAt - a.finishedAt);

  // Countdown matches (a starting score set, e.g. 501 darts) rank lowest-remaining
  // first; regular point-tally matches rank highest score first.
  function rankedPlayerIds(m) {
    return [...m.playerIds].sort((a, b) => {
      const av = m.scores[a] || 0, bv = m.scores[b] || 0;
      return m.startingScore ? av - bv : bv - av;
    });
  }

  const record = useMemo(() => {
    const tally = {};
    for (const m of history) {
      if (!m.winnerId) continue;
      tally[m.winnerId] = tally[m.winnerId] || { wins: 0, losses: 0 };
      tally[m.winnerId].wins += 1;
      for (const pid of m.playerIds) {
        if (pid === m.winnerId) continue;
        tally[pid] = tally[pid] || { wins: 0, losses: 0 };
        tally[pid].losses += 1;
      }
    }
    return tally;
  }, [history]);

  const leaderboard = players
    .map(p => ({ ...p, wins: record[p.id]?.wins || 0, losses: record[p.id]?.losses || 0 }))
    .filter(p => p.wins > 0 || p.losses > 0)
    .sort((a, b) => b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name));

  function writeBoard(fn) {
    onUpdate(i => {
      const next = emptyBoard(i.template_data);
      fn(next);
      i.template_data = next;
    });
  }

  function addPlayer() {
    const name = newPlayer.trim();
    if (!name) return;
    if (players.some(p => p.name.toLowerCase() === name.toLowerCase())) { setNewPlayer(""); return; }
    writeBoard(b => { b.players = [...b.players, { id: genId(), name }]; });
    setNewPlayer("");
  }

  function removePlayer(id) {
    writeBoard(b => {
      b.players = b.players.filter(p => p.id !== id);
      b.matches = b.matches.map(m => {
        if (m.finishedAt || !(id in m.scores)) return m;
        const scores = { ...m.scores };
        delete scores[id];
        return { ...m, playerIds: m.playerIds.filter(pid => pid !== id), scores };
      });
    });
    setSelectedIds(prev => prev.filter(pid => pid !== id));
  }

  function toggleSelected(id) {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(pid => pid !== id) : [...prev, id]);
  }

  function startMatch() {
    if (selectedIds.length === 0) return;
    const initial = Math.abs(Number(startingScore)) || 0;
    const scores = {};
    selectedIds.forEach(id => { scores[id] = initial; });
    writeBoard(b => {
      b.matches = [...b.matches, {
        id: genId(),
        name: matchName.trim() || `Match ${matches.length + 1}`,
        createdAt: Date.now(),
        finishedAt: null,
        playerIds: [...selectedIds],
        scores,
        winnerId: null,
        startingScore: initial || null,
      }];
    });
    setMatchName("");
    setStartingScore("");
    setSelectedIds([]);
  }

  function adjustScore(playerId, delta) {
    if (!delta) return;
    writeBoard(b => {
      b.matches = b.matches.map(m => {
        if (m.id !== activeMatch.id) return m;
        return { ...m, scores: { ...m.scores, [playerId]: (m.scores[playerId] || 0) + delta } };
      });
    });
  }

  function applyCustomDelta(playerId) {
    const val = Number(customDelta[playerId]);
    if (!val || isNaN(val)) return;
    adjustScore(playerId, val);
    setCustomDelta(prev => ({ ...prev, [playerId]: "" }));
  }

  // Countdown matches always subtract whatever's entered, regardless of sign typed.
  function applyCountdownThrow(playerId) {
    const val = Math.abs(Number(customDelta[playerId]));
    if (!val || isNaN(val)) return;
    adjustScore(playerId, -val);
    setCustomDelta(prev => ({ ...prev, [playerId]: "" }));
  }

  function cancelMatch() {
    writeBoard(b => { b.matches = b.matches.filter(m => m.id !== activeMatch.id); });
    setPickingWinner(false);
  }

  function finishMatch(winnerId) {
    writeBoard(b => {
      b.matches = b.matches.map(m => m.id === activeMatch.id ? { ...m, finishedAt: Date.now(), winnerId: winnerId || null } : m);
    });
    setPickingWinner(false);
  }

  function deleteMatch(id) {
    writeBoard(b => { b.matches = b.matches.filter(m => m.id !== id); });
  }

  function playerName(id) {
    return players.find(p => p.id === id)?.name || "?";
  }

  return (
    <div>
      {/* Players */}
      <Section label="players">
        {players.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {players.map(p => (
              <span
                key={p.id}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[calc((12/12)*var(--base-font-size))] font-extrabold bg-black text-white border-2 border-black break-all"
              >
                {p.name}
                <button onClick={() => removePlayer(p.id)} className="opacity-60 hover:opacity-100 ml-0.5">×</button>
              </span>
            ))}
          </div>
        )}
        {players.length === 0 && (
          <p className="text-[calc((12/12)*var(--base-font-size))] font-bold text-black/30 mb-3">add the friends playing on this board</p>
        )}
        <div className="flex gap-2">
          <input
            className="flex-1 min-w-0 bg-[#FFF8EE] border-2 border-black rounded-xl px-4 py-2.5 text-[calc((13/12)*var(--base-font-size))] font-bold text-black outline-none placeholder:text-black/30 focus:bg-white transition"
            placeholder="player name"
            value={newPlayer}
            onChange={(e) => setNewPlayer(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addPlayer(); } }}
          />
          <button
            onClick={addPlayer}
            className="shrink-0 text-[calc((12/12)*var(--base-font-size))] font-extrabold border-2 border-black rounded-xl px-4 py-2 shadow-hard-sm bg-white transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px]"
          >
            + add
          </button>
        </div>
      </Section>

      {/* Leaderboard */}
      {leaderboard.length > 0 && (
        <Section label="leaderboard">
          <div className="flex flex-col gap-2">
            {leaderboard.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="text-[calc((11/12)*var(--base-font-size))] font-extrabold text-black/30 w-4">{idx + 1}</span>
                  <span className="text-[calc((13/12)*var(--base-font-size))] font-extrabold text-black">{p.name}</span>
                </div>
                <span className="text-[calc((11/12)*var(--base-font-size))] font-extrabold">
                  <span className="text-[#FF6A00]">{p.wins}W</span>
                  <span className="text-black/30"> · </span>
                  <span className="text-black/40">{p.losses}L</span>
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Active match */}
      <Section label={activeMatch ? "current match" : "start a match"}>
        {!activeMatch && (
          <>
            {players.length === 0 ? (
              <p className="text-[calc((12/12)*var(--base-font-size))] font-bold text-black/30">add players above first</p>
            ) : (
              <>
                <input
                  className="w-full bg-[#FFF8EE] border-2 border-black rounded-xl px-4 py-2.5 text-[calc((13/12)*var(--base-font-size))] font-bold text-black outline-none placeholder:text-black/30 focus:bg-white transition mb-3"
                  placeholder={`match name (e.g. "501 darts")`}
                  value={matchName}
                  onChange={(e) => setMatchName(e.target.value)}
                />
                <input
                  type="number"
                  inputMode="numeric"
                  className="w-full bg-[#FFF8EE] border-2 border-black rounded-xl px-4 py-2.5 text-[calc((13/12)*var(--base-font-size))] font-bold text-black outline-none placeholder:text-black/30 focus:bg-white transition mb-3"
                  placeholder="starting score (optional — e.g. 501 for darts)"
                  value={startingScore}
                  onChange={(e) => setStartingScore(e.target.value)}
                />
                <div className="flex flex-wrap gap-2 mb-3">
                  {players.map(p => (
                    <button
                      key={p.id}
                      onClick={() => toggleSelected(p.id)}
                      className="px-3 py-1.5 rounded-xl text-[calc((11/12)*var(--base-font-size))] font-extrabold border-2 border-black whitespace-nowrap"
                      style={{
                        background: selectedIds.includes(p.id) ? "#FF6A00" : "#fff",
                        color: selectedIds.includes(p.id) ? "#fff" : "#000",
                      }}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
                <button
                  onClick={startMatch}
                  disabled={selectedIds.length === 0}
                  className="w-full text-[calc((12/12)*var(--base-font-size))] font-extrabold border-2 border-black rounded-xl px-3 py-2.5 shadow-hard-sm bg-black text-white transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px] disabled:opacity-30"
                >
                  start match
                </button>
              </>
            )}
          </>
        )}

        {activeMatch && !pickingWinner && (
          <>
            <p className="text-[calc((13/12)*var(--base-font-size))] font-extrabold text-black mb-3">
              {activeMatch.name}
              {activeMatch.startingScore ? <span className="text-black/40"> · starting from {activeMatch.startingScore}</span> : null}
            </p>
            <div className="flex flex-col gap-4">
              {activeMatch.playerIds.map(pid => (
                <div key={pid} className="border-2 border-black/10 rounded-2xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[calc((13/12)*var(--base-font-size))] font-extrabold text-black">{playerName(pid)}</span>
                    <span className="text-[calc((22/12)*var(--base-font-size))] font-extrabold text-[#FF6A00] tabular-nums">{activeMatch.scores[pid] || 0}</span>
                  </div>
                  {activeMatch.startingScore ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="score thrown"
                        value={customDelta[pid] || ""}
                        onChange={(e) => setCustomDelta(prev => ({ ...prev, [pid]: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCountdownThrow(pid); } }}
                        className="flex-1 min-w-0 bg-[#FFF8EE] border-2 border-black/20 focus:border-black rounded-lg px-2 py-1.5 text-center text-black text-[calc((12/12)*var(--base-font-size))] font-bold outline-none transition placeholder:text-black/30"
                      />
                      <button
                        onClick={() => applyCountdownThrow(pid)}
                        className="shrink-0 px-3 py-1.5 rounded-lg text-[calc((11/12)*var(--base-font-size))] font-extrabold border-2 border-black bg-white transition-all active:shadow-none active:translate-x-[2px] active:translate-y-[2px] shadow-hard-sm"
                      >
                        subtract
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap">
                      {SCORE_STEPS.map(step => (
                        <button
                          key={step}
                          onClick={() => adjustScore(pid, step)}
                          className="px-3 py-1.5 rounded-lg text-[calc((11/12)*var(--base-font-size))] font-extrabold border-2 border-black bg-white transition-all active:shadow-none active:translate-x-[2px] active:translate-y-[2px] shadow-hard-sm"
                        >
                          {step > 0 ? `+${step}` : step}
                        </button>
                      ))}
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="custom"
                        value={customDelta[pid] || ""}
                        onChange={(e) => setCustomDelta(prev => ({ ...prev, [pid]: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCustomDelta(pid); } }}
                        className="w-20 bg-[#FFF8EE] border-2 border-black/20 focus:border-black rounded-lg px-2 py-1.5 text-center text-black text-[calc((12/12)*var(--base-font-size))] font-bold outline-none transition placeholder:text-black/30"
                      />
                      <button
                        onClick={() => applyCustomDelta(pid)}
                        className="px-2.5 py-1.5 rounded-lg text-[calc((11/12)*var(--base-font-size))] font-extrabold border-2 border-black bg-white transition-all active:shadow-none active:translate-x-[2px] active:translate-y-[2px] shadow-hard-sm"
                      >
                        apply
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setPickingWinner(true)}
                className="flex-1 text-[calc((12/12)*var(--base-font-size))] font-extrabold border-2 border-black rounded-xl px-3 py-2.5 shadow-hard-sm bg-black text-white transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px]"
              >
                finish match
              </button>
              <button
                onClick={cancelMatch}
                className="text-[calc((12/12)*var(--base-font-size))] font-extrabold border-2 border-black rounded-xl px-3 py-2.5 shadow-hard-sm bg-white text-black transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px]"
              >
                cancel
              </button>
            </div>
          </>
        )}

        {activeMatch && pickingWinner && (
          <>
            <p className="text-[calc((12/12)*var(--base-font-size))] font-extrabold text-black/60 mb-3">who won?</p>
            <div className="flex flex-col gap-2 mb-3">
              {rankedPlayerIds(activeMatch).map(pid => (
                <button
                  key={pid}
                  onClick={() => finishMatch(pid)}
                  className="w-full flex items-center justify-between border-2 border-black rounded-xl px-4 py-2.5 shadow-hard-sm bg-white transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px]"
                >
                  <span className="font-extrabold text-black">{playerName(pid)}</span>
                  <span className="font-extrabold text-[#FF6A00] tabular-nums">{activeMatch.scores[pid] || 0}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => finishMatch(null)}
                className="flex-1 text-[calc((12/12)*var(--base-font-size))] font-extrabold border-2 border-black rounded-xl px-3 py-2 shadow-hard-sm bg-[#FFF8EE] transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px]"
              >
                no winner / draw
              </button>
              <button
                onClick={() => setPickingWinner(false)}
                className="text-[calc((12/12)*var(--base-font-size))] font-extrabold border-2 border-black rounded-xl px-3 py-2 shadow-hard-sm bg-white transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px]"
              >
                back
              </button>
            </div>
          </>
        )}
      </Section>

      {/* History */}
      {history.length > 0 && (
        <Section label="history">
          <div className="flex flex-col gap-3">
            {history.map(m => (
              <div key={m.id} className="border-2 border-black/10 rounded-2xl p-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[calc((12/12)*var(--base-font-size))] font-extrabold text-black">{m.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[calc((10/12)*var(--base-font-size))] font-bold text-black/40">{timeAgo(m.finishedAt)}</span>
                    <button
                      onClick={() => deleteMatch(m.id)}
                      className="text-black/30 hover:text-black text-[calc((16/12)*var(--base-font-size))] leading-none transition font-bold"
                      title="delete"
                    >
                      ×
                    </button>
                  </div>
                </div>
                <p className="text-[calc((11/12)*var(--base-font-size))] font-bold text-black/60">
                  {rankedPlayerIds(m)
                    .map(pid => `${playerName(pid)}${pid === m.winnerId ? " 🏆" : ""} ${m.scores[pid] || 0}`)
                    .join(" · ")}
                </p>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
