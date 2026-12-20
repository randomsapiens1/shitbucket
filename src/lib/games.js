// Game records, stored on the permanent "gamelog" idea as template_data:
// {
//   games:    [{ id, name, type, scoring, playerCount, startingScore, target, createdAt }],
//   players:  [{ id, name }],
//   sessions: [{ id, gameId, scoring, startingScore, target, playerIds, rounds: [{ [playerId]: number }],
//                winnerIds: [playerId], startedAt, finishedAt }]
// }
// A session copies its game's scoring rules when it starts, so editing a game later
// never rewrites past results.

export const GAME_TYPES = [
  { key: "board", label: "Board" },
  { key: "card", label: "Card" },
  { key: "video", label: "Video" },
  { key: "sport", label: "Sport" },
  { key: "party", label: "Party" },
  { key: "other", label: "Other" },
];

export const SCORING = [
  { key: "winloss", label: "Win / lose", hint: "Just record who won. Chess, Catan, Mario Kart." },
  { key: "highest", label: "Highest score", hint: "Add points each round, most points wins. Scrabble, Uno." },
  { key: "lowest", label: "Lowest score", hint: "Add points each round, fewest points wins. Golf, Hearts." },
  { key: "countdown", label: "Count down", hint: "Start from a number, first to zero wins. Darts 501." },
];

export const scoringLabel = (key) => SCORING.find(s => s.key === key)?.label || key;
export const typeLabel = (key) => GAME_TYPES.find(t => t.key === key)?.label || "Other";

export function emptyBook(data) {
  return {
    games: data?.games || [],
    players: data?.players || [],
    sessions: data?.sessions || [],
  };
}

// Running total per player. Count-down sessions return what each player has left.
export function sessionTotals(session) {
  const totals = {};
  session.playerIds.forEach(p => { totals[p] = 0; });
  (session.rounds || []).forEach(r => {
    Object.entries(r).forEach(([p, v]) => { if (p in totals) totals[p] += Number(v) || 0; });
  });
  if (session.scoring === "countdown") {
    Object.keys(totals).forEach(p => { totals[p] = (session.startingScore || 0) - totals[p]; });
  }
  return totals;
}

// Players best-first for the session's scoring rule
export function rankPlayers(session) {
  const totals = sessionTotals(session);
  const ascending = session.scoring === "lowest" || session.scoring === "countdown";
  return [...session.playerIds].sort((a, b) => (ascending ? totals[a] - totals[b] : totals[b] - totals[a]));
}

// Who is winning right now (ties included); nobody for win/lose games or before any round
export function leadingPlayers(session) {
  if (session.scoring === "winloss" || !(session.rounds || []).length) return [];
  const totals = sessionTotals(session);
  const ranked = rankPlayers(session);
  const best = totals[ranked[0]];
  return ranked.filter(p => totals[p] === best);
}

// The game is decided: someone reached zero (count down) or the target (highest score)
export function reachedEnd(session) {
  const totals = sessionTotals(session);
  if (session.scoring === "countdown") return Object.values(totals).some(v => v <= 0);
  if (session.scoring === "highest" && session.target) return Object.values(totals).some(v => v >= session.target);
  return false;
}

// Win/played record per player for one game (or every game when gameId is null)
export function playerStats(book, gameId = null) {
  const stats = {};
  book.sessions
    .filter(s => s.finishedAt && (!gameId || s.gameId === gameId))
    .forEach(s => {
      s.playerIds.forEach(p => {
        stats[p] = stats[p] || { wins: 0, played: 0 };
        stats[p].played += 1;
        if ((s.winnerIds || []).includes(p)) stats[p].wins += 1;
      });
    });
  return book.players
    .filter(p => stats[p.id])
    .map(p => ({ ...p, ...stats[p.id], rate: Math.round((stats[p.id].wins / stats[p.id].played) * 100) }))
    .sort((a, b) => b.wins - a.wins || b.rate - a.rate || a.name.localeCompare(b.name));
}

// Best single-session score for a scored game
export function bestScore(book, game) {
  if (game.scoring !== "highest" && game.scoring !== "lowest") return null;
  let best = null;
  book.sessions
    .filter(s => s.finishedAt && s.gameId === game.id && (s.rounds || []).length)
    .forEach(s => {
      const totals = sessionTotals(s);
      s.playerIds.forEach(p => {
        const v = totals[p];
        if (best === null || (game.scoring === "highest" ? v > best.value : v < best.value)) best = { value: v, playerId: p };
      });
    });
  return best;
}
