"use client";
import { useMemo, useState } from "react";
import { genId } from "@/lib/utils";
import { emptyBook, playerStats, bestScore, sessionTotals, rankPlayers, scoringLabel, typeLabel } from "@/lib/games";
import PageHeader from "@/components/ui/PageHeader";
import GameSheet from "@/components/games/GameSheet";
import SetupSheet from "@/components/games/SetupSheet";
import SessionScreen from "@/components/games/SessionScreen";
import { CARD, LABEL, PRIMARY, ACCENT, BackHeader, shortDate } from "@/components/games/ui";
import { useQuickAction } from "@/lib/quickActions";

function timeAgoShort(ts) {
  const days = Math.floor((Date.now() - ts) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return shortDate(ts);
}

function Leaderboard({ stats, empty }) {
  if (!stats.length) return <p className="text-[14px] text-black/45">{empty}</p>;
  const top = stats[0].wins;
  return (
    <div className="flex flex-col">
      {stats.map((p, i) => (
        <div key={p.id} className={`flex items-center gap-3 h-12 ${i > 0 ? "border-t border-black/[0.06]" : ""}`}>
          <span className="w-5 text-[13px] text-black/40 tabular-nums">{i + 1}</span>
          <span className="flex-1 text-[15px] font-semibold truncate">{p.name}{p.wins === top && top > 0 ? " 🏆" : ""}</span>
          <span className="text-[13px] text-black/45 tabular-nums w-[64px] text-right">{p.played} played</span>
          <span className="text-[13px] text-black/45 tabular-nums w-[40px] text-right">{p.rate}%</span>
          <span className="text-[20px] font-bold tracking-[-0.03em] tabular-nums w-8 text-right">{p.wins}</span>
        </div>
      ))}
    </div>
  );
}

// Permanent Games tab: a record book of games, who played and who won
export default function GamesPage({ idea, onUpdate, onOpenNav }) {
  const book = useMemo(() => emptyBook(idea.template_data), [idea.template_data]);
  const [gameId, setGameId] = useState(null); // open game page
  const [gameSheet, setGameSheet] = useState(null); // "new" | game id being edited
  const [setupFor, setSetupFor] = useState(null); // game id choosing players
  const [sessionId, setSessionId] = useState(null); // live session on screen
  const [openResult, setOpenResult] = useState(null);
  const [confirmDeleteResult, setConfirmDeleteResult] = useState(null);

  // "New game" quick action from the bottom bar
  useQuickAction("new-game", () => { setGameId(null); setGameSheet("new"); });

  const gameById = (id) => book.games.find(g => g.id === id);
  const nameOf = (id) => book.players.find(p => p.id === id)?.name || "?";
  const game = gameId ? gameById(gameId) : null;
  const live = book.sessions.filter(s => !s.finishedAt);
  const liveSession = sessionId ? book.sessions.find(s => s.id === sessionId) : null;

  function writeBook(fn) {
    onUpdate(i => {
      const next = fn(emptyBook(i.template_data));
      i.template_data = { ...(i.template_data || {}), ...next };
    });
  }

  const updateSession = (id, fn) => writeBook(b => ({ ...b, sessions: b.sessions.map(s => (s.id === id ? fn(s) : s)) }));

  // ── Games ──
  function saveGame(fields) {
    if (gameSheet === "new") {
      const g = { id: genId(), createdAt: Date.now(), ...fields };
      writeBook(b => ({ ...b, games: [...b.games, g] }));
      setGameId(g.id);
    } else {
      writeBook(b => ({ ...b, games: b.games.map(g => (g.id === gameSheet ? { ...g, ...fields } : g)) }));
    }
    setGameSheet(null);
  }

  function deleteGame() {
    const id = gameSheet;
    writeBook(b => ({ ...b, games: b.games.filter(g => g.id !== id), sessions: b.sessions.filter(s => s.gameId !== id) }));
    setGameSheet(null);
    setGameId(null);
  }

  // ── Sessions ──
  function startSession(picked) {
    const g = gameById(setupFor);
    const newPlayers = picked.filter(p => !p.id).map(p => ({ id: genId(), name: p.name }));
    let n = 0;
    const playerIds = picked.map(p => p.id || newPlayers[n++].id);
    const s = {
      id: genId(),
      gameId: g.id,
      scoring: g.scoring,
      startingScore: g.startingScore || null,
      target: g.target || null,
      playerIds,
      rounds: [],
      winnerIds: [],
      startedAt: Date.now(),
      finishedAt: null,
    };
    writeBook(b => ({ ...b, players: [...b.players, ...newPlayers], sessions: [...b.sessions, s] }));
    setSetupFor(null);
    setSessionId(s.id);
  }

  const addRound = (round) => updateSession(sessionId, s => ({ ...s, rounds: [...(s.rounds || []), round] }));
  const undoRound = () => updateSession(sessionId, s => ({ ...s, rounds: (s.rounds || []).slice(0, -1) }));
  function finishSession(winnerIds) {
    updateSession(sessionId, s => ({ ...s, winnerIds, finishedAt: Date.now() }));
    setGameId(liveSession?.gameId || gameId);
    setSessionId(null);
  }
  function discardSession() {
    const id = sessionId;
    writeBook(b => ({ ...b, sessions: b.sessions.filter(s => s.id !== id) }));
    setSessionId(null);
  }
  function deleteResult(id) {
    writeBook(b => ({ ...b, sessions: b.sessions.filter(s => s.id !== id) }));
    setConfirmDeleteResult(null);
    setOpenResult(null);
  }

  const overlays = (
    <>
      <GameSheet
        open={!!gameSheet}
        game={gameSheet && gameSheet !== "new" ? gameById(gameSheet) : null}
        onSave={saveGame}
        onDelete={deleteGame}
        onClose={() => setGameSheet(null)}
      />
      <SetupSheet open={!!setupFor} game={setupFor ? gameById(setupFor) : null} book={book} onStart={startSession} onClose={() => setSetupFor(null)} />
      <SessionScreen
        open={!!liveSession}
        session={liveSession}
        game={liveSession ? gameById(liveSession.gameId) : null}
        nameOf={nameOf}
        onAddRound={addRound}
        onUndoRound={undoRound}
        onFinish={finishSession}
        onDiscard={discardSession}
        onClose={() => setSessionId(null)}
      />
    </>
  );

  const liveCards = (list) => list.length > 0 && (
    <div className="flex flex-col gap-2 mb-6">
      {list.map(s => {
        const g = gameById(s.gameId);
        return (
          <button key={s.id} onClick={() => setSessionId(s.id)} className="w-full text-left rounded-[22px] p-4 flex items-center gap-3 text-white" style={{ background: ACCENT }}>
            <span className="flex-1 min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/75">In progress · started {timeAgoShort(s.startedAt)}</span>
              <span className="block text-[18px] font-bold tracking-[-0.02em] mt-0.5 truncate">{g?.name || "Game"}</span>
              <span className="block text-[13px] text-white/80 truncate">{s.playerIds.map(nameOf).join(", ")}</span>
            </span>
            <span className="h-10 px-4 rounded-full bg-white text-[14px] font-semibold flex items-center" style={{ color: ACCENT }}>Resume</span>
          </button>
        );
      })}
    </div>
  );

  // ── One game's page ──
  if (game) {
    const stats = playerStats(book, game.id);
    const results = book.sessions.filter(s => s.gameId === game.id && s.finishedAt).sort((a, b) => b.finishedAt - a.finishedAt);
    const best = bestScore(book, game);
    return (
      <div className="pb-16 lg:max-w-[720px]">
        <BackHeader
          title={game.name}
          onBack={() => setGameId(null)}
          action={
            <button onClick={() => setGameSheet(game.id)} className="h-10 px-4 rounded-full bg-[#F0F0F0] text-[14px] font-semibold shrink-0">Edit</button>
          }
        />

        <p className="text-[14px] text-black/50 -mt-3 mb-5">
          {typeLabel(game.type)} · {scoringLabel(game.scoring)}{game.startingScore ? ` from ${game.startingScore}` : ""}{game.target ? ` · to ${game.target}` : ""} · {game.playerCount} players
        </p>

        {liveCards(live.filter(s => s.gameId === game.id))}

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className={`${CARD} p-4`}>
            <p className={LABEL}>Played</p>
            <p className="text-[34px] font-bold tracking-[-0.04em] tabular-nums leading-none mt-2">{results.length}</p>
            <p className="text-[13px] text-black/50 mt-1.5">{results.length ? `Last ${timeAgoShort(results[0].finishedAt)}` : "Not yet"}</p>
          </div>
          <div className={`${CARD} p-4`}>
            <p className={LABEL}>{best ? (game.scoring === "lowest" ? "Lowest score" : "High score") : "Champion"}</p>
            {best ? (
              <>
                <p className="text-[34px] font-bold tracking-[-0.04em] tabular-nums leading-none mt-2">{best.value}</p>
                <p className="text-[13px] text-black/50 mt-1.5 truncate">{nameOf(best.playerId)}</p>
              </>
            ) : (
              <>
                <p className="text-[22px] font-bold tracking-[-0.03em] leading-tight mt-2 truncate">{stats[0]?.name || "—"}</p>
                <p className="text-[13px] text-black/50 mt-1.5">{stats[0] ? `${stats[0].wins} ${stats[0].wins === 1 ? "win" : "wins"}` : "No results yet"}</p>
              </>
            )}
          </div>
        </div>

        <div className={`${CARD} p-4 mb-5`}>
          <div className="flex items-baseline justify-between mb-1">
            <p className={LABEL}>Leaderboard</p>
            <p className="text-[11px] text-black/40">wins</p>
          </div>
          <Leaderboard stats={stats} empty="Finish a game to start the leaderboard." />
        </div>

        <button onClick={() => setSetupFor(game.id)} className={PRIMARY}>Start a game</button>

        {results.length > 0 && (
          <div className="mt-8">
            <p className="text-[20px] font-bold tracking-[-0.02em] mb-3">History</p>
            <div className="flex flex-col gap-2">
              {results.map(s => {
                const totals = sessionTotals(s);
                const scored = s.scoring !== "winloss" && (s.rounds || []).length > 0;
                const order = scored ? rankPlayers(s) : [...s.winnerIds, ...s.playerIds.filter(p => !s.winnerIds.includes(p))];
                const expanded = openResult === s.id;
                return (
                  <div key={s.id} className={`${CARD} p-4`}>
                    <button onClick={() => { setOpenResult(expanded ? null : s.id); setConfirmDeleteResult(null); }} className="w-full text-left">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[16px] font-bold tracking-[-0.01em] truncate">
                          {s.winnerIds.length > 1 ? `Tie: ${s.winnerIds.map(nameOf).join(" & ")}` : `${nameOf(s.winnerIds[0])} won`}
                        </span>
                        <span className="text-[12px] text-black/45 shrink-0">{shortDate(s.finishedAt)}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {order.map(p => {
                          const won = s.winnerIds.includes(p);
                          return (
                            <span key={p} className="h-7 px-2.5 rounded-full text-[12px] font-medium flex items-center gap-1" style={won ? { background: ACCENT, color: "#fff" } : { background: "#fff" }}>
                              {nameOf(p)}{scored && <span className={won ? "text-white/80" : "text-black/45"}>{totals[p]}</span>}
                            </span>
                          );
                        })}
                      </div>
                    </button>
                    {expanded && (
                      <div className="mt-3 pt-3 border-t border-black/[0.06]">
                        <p className="text-[13px] text-black/50 mb-2">
                          {scored ? `${s.rounds.length} ${s.rounds.length === 1 ? "round" : "rounds"} · ` : ""}{new Date(s.finishedAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        </p>
                        {confirmDeleteResult === s.id ? (
                          <div className="flex gap-2">
                            <button onClick={() => setConfirmDeleteResult(null)} className="flex-1 h-10 rounded-[14px] bg-white text-[14px] font-semibold">Keep</button>
                            <button onClick={() => deleteResult(s.id)} className="flex-1 h-10 rounded-[14px] bg-[#E5484D] text-white text-[14px] font-semibold">Delete result</button>
                          </div>
                        ) : (
                          <button onClick={() => setConfirmDeleteResult(s.id)} className="text-[13px] font-medium text-[#E5484D]">Delete this result</button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {overlays}
      </div>
    );
  }

  // ── Home: all games ──
  const allStats = playerStats(book);
  const finished = book.sessions.filter(s => s.finishedAt);
  return (
    <div className="pb-16">
      <PageHeader title="Games" onOpenNav={onOpenNav} />

      <div className="lg:grid lg:grid-cols-2 lg:gap-x-10 lg:items-start">
      <div>
      {liveCards(live)}

      {book.games.length === 0 ? (
        <div className={`${CARD} p-5 mb-4`}>
          <p className={LABEL}>Get started</p>
          <p className="text-[22px] font-bold tracking-[-0.03em] mt-1.5">Add a game you play</p>
          <p className="text-[14px] text-black/55 mt-1.5 leading-relaxed">
            Pick how it&apos;s scored and how many people usually play. Every game you finish is kept, with a leaderboard per game.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div className={`${CARD} p-4`}>
              <p className={LABEL}>Games played</p>
              <p className="text-[34px] font-bold tracking-[-0.04em] tabular-nums leading-none mt-2">{finished.length}</p>
              <p className="text-[13px] text-black/50 mt-1.5">{book.games.length} {book.games.length === 1 ? "game" : "games"} · {book.players.length} players</p>
            </div>
            <div className={`${CARD} p-4`}>
              <p className={LABEL}>Most wins</p>
              <p className="text-[22px] font-bold tracking-[-0.03em] leading-tight mt-2 truncate">{allStats[0]?.name || "—"}</p>
              <p className="text-[13px] text-black/50 mt-1.5">{allStats[0] ? `${allStats[0].wins} ${allStats[0].wins === 1 ? "win" : "wins"} overall` : "No results yet"}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2 mb-4">
            {[...book.games]
              .map(g => ({ g, last: Math.max(0, ...book.sessions.filter(s => s.gameId === g.id).map(s => s.finishedAt || s.startedAt || 0)) }))
              .sort((a, b) => b.last - a.last || a.g.name.localeCompare(b.g.name))
              .map(({ g, last }) => {
                const played = finished.filter(s => s.gameId === g.id).length;
                const leader = playerStats(book, g.id)[0];
                return (
                  <button key={g.id} onClick={() => setGameId(g.id)} className={`${CARD} w-full text-left p-4 flex items-center gap-3`}>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[18px] font-bold tracking-[-0.02em] truncate">{g.name}</span>
                      <span className="block text-[13px] text-black/50 mt-0.5 truncate">
                        {typeLabel(g.type)} · {scoringLabel(g.scoring)} · {played} played{last ? ` · ${timeAgoShort(last)}` : ""}
                      </span>
                      {leader && <span className="block text-[13px] mt-1.5 truncate">🏆 {leader.name} <span className="text-black/45">· {leader.wins} {leader.wins === 1 ? "win" : "wins"}</span></span>}
                    </span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
                  </button>
                );
              })}
          </div>
        </>
      )}

      <button onClick={() => setGameSheet("new")} className={PRIMARY}>+ New game</button>
      </div>

      {/* Right-hand column on laptop: everyone's wins */}
      <div className="lg:[&>*:first-child]:mt-0">
      {allStats.length > 0 && (
        <div className={`${CARD} p-4 mt-6`}>
          <div className="flex items-baseline justify-between mb-1">
            <p className={LABEL}>All players</p>
            <p className="text-[11px] text-black/40">wins</p>
          </div>
          <Leaderboard stats={allStats} empty="" />
        </div>
      )}
      </div>
      </div>
      {overlays}
    </div>
  );
}
