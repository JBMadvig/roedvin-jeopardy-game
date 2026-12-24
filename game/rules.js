import { randomUUID } from "node:crypto";

export function check(condition, reason = "invalid") {
  if (!condition) throw new Error(reason);
}

export function createGame(board, owner, code) {
  const { columns, rows, cards, rules, font, size } = board.content;
  check(
    columns.length > 0 &&
      columns.length <= 12 &&
      rows.length > 0 &&
      rows.length <= 12,
  );
  check(cards.length === rows.length * columns.length);
  const grid = cards.map(({ question, answer, points }, index) => {
    const value = points || rows[Math.floor(index / columns.length)];
    check(Number.isInteger(value) && value > 0 && value <= 100000);
    return {
      question,
      answer,
      value,
      available: !!(question.text.trim() || question.kind),
    };
  });
  check(
    grid.some((c) => c.available),
    "empty",
  );
  return {
    code,
    owner,
    board: board.id,
    title: board.title,
    display: randomUUID(),
    columns,
    grid,
    rules,
    font,
    size,
    players: [],
    done: [],
    phase: "lobby",
    invite: false,
    limit: 32,
    epoch: 0,
    index: -1,
    winner: "",
    blocked: [],
    open: false,
  };
}

export function join(g, { name, avatar }) {
  check(g.invite && g.phase !== "finished", "closed");
  check(g.players.length < g.limit, "full");
  name = name.trim();
  check(
    name.length &&
      name.length <= 24 &&
      Number.isInteger(avatar) &&
      avatar >= 0 &&
      avatar < 8,
  );
  check(
    !g.players.some((p) => p.name.toLowerCase() === name.toLowerCase()),
    "taken",
  );
  const player = {
    name,
    avatar,
    score: 0,
    id: randomUUID(),
    key: randomUUID(),
  };
  g.players.push(player);
  return player;
}

// The server calls this synchronously, in receive order. Every lock change
// invalidates packets still in transit from a previous buzz window.
function gate(g, open) {
  g.epoch++;
  g.open = open;
  g.winner = "";
}

export function buzz(g, id, epoch) {
  if (
    g.phase !== "question" ||
    g.invite ||
    !g.open ||
    epoch !== g.epoch ||
    g.blocked.includes(id) ||
    !g.players.some((p) => p.id === id)
  )
    return false;
  gate(g, false);
  g.winner = id;
  return true;
}

function playback(g) {
  g.play = {
    position: currentFace(g)?.start || 0,
    playing: false,
    at: Date.now(),
  };
}

export function currentFace(g) {
  if (g.phase === "question" || g.phase === "answer")
    return g.grid[g.index][g.phase];
}

function snapshot(g, player) {
  const { index, phase, winner, open, blocked, done, play } = g;
  g.undo = structuredClone({
    player: player.id,
    score: player.score,
    state: { index, phase, winner, open, blocked, done, play },
  });
}

export function host(g, m) {
  const question = g.phase === "question";
  const player = g.players.find((p) => p.id === m.id);
  check(g.phase !== "finished");
  switch (m.type) {
    case "invite":
      check(
        Number.isInteger(m.limit) &&
          m.limit >= Math.max(1, g.players.length) &&
          m.limit <= 100,
      );
      g.limit = m.limit;
      if (g.invite !== !!m.open) g.epoch++;
      g.invite = !!m.open;
      if (g.invite && g.play?.playing) {
        const elapsed = (Date.now() - g.play.at) / 1000;
        g.play = {
          position: g.play.position + elapsed,
          at: Date.now(),
          playing: false,
        };
      }
      break;
    case "start":
      check(g.phase === "lobby");
      g.phase = "board";
      g.invite = false;
      break;
    case "select":
      check(
        g.phase === "board" &&
          Number.isInteger(m.index) &&
          g.grid[m.index]?.available,
      );
      g.index = m.index;
      g.done = g.done.filter((i) => i !== m.index);
      g.phase = "question";
      g.blocked = [];
      gate(g, !g.rules.manual);
      playback(g);
      break;
    case "gate":
      check(question);
      gate(g, !!m.open);
      break;
    case "wrong":
    case "correct": {
      const responder = g.players.find((p) => p.id === g.winner);
      check(question && responder && m.epoch === g.epoch);
      snapshot(g, responder);
      const points = g.grid[g.index].value;
      if (m.type === "wrong") {
        if (g.rules.penalty) responder.score -= points;
        if (!g.rules.retry) g.blocked.push(responder.id);
        gate(g, true);
      } else {
        responder.score += points;
        gate(g, false);
        g.phase = "answer";
        playback(g);
      }
      break;
    }
    case "reveal":
      check(question);
      gate(g, false);
      g.phase = "answer";
      playback(g);
      break;
    case "skip":
    case "continue":
      check(question || g.phase === "answer");
      g.done.push(g.index);
      g.index = -1;
      g.phase = "board";
      gate(g, false);
      break;
    case "adjust":
      check(player && Number.isInteger(m.delta) && Math.abs(m.delta) <= 100000);
      // A score correction has no effect on the board or the current buzzer.
      g.undo = { player: player.id, score: player.score };
      player.score += m.delta;
      break;
    case "undo": {
      const prev = g.undo;
      check(prev);
      g.players.find((p) => p.id === prev.player).score = prev.score;
      if (prev.state) {
        Object.assign(g, prev.state);
        g.epoch++;
      }
      delete g.undo;
      break;
    }
    case "remove":
      check(player);
      g.players.splice(g.players.indexOf(player), 1);
      if (g.winner === player.id) gate(g, true);
      delete g.undo;
      break;
    case "media":
      check(
        currentFace(g)?.kind && Number.isFinite(m.position) && m.position >= 0,
      );
      g.play = { playing: !!m.playing, position: m.position, at: Date.now() };
      break;
    case "finish":
      g.phase = "finished";
      g.invite = false;
      gate(g, false);
      break;
    default:
      throw new Error("invalid");
  }
}

export function view(g, role) {
  const { title, phase, invite, limit, winner, open, blocked, epoch, index } =
    g;
  const state = {
    title,
    phase,
    invite,
    limit,
    winner,
    open: open && !invite,
    blocked,
    epoch,
    index,
    players: g.players.map(({ key, ...publicPlayer }) => publicPlayer),
    category: g.columns[index % g.columns.length],
    points: g.grid[index]?.value,
  };
  if (role === "player") return state;
  return {
    ...state,
    code: g.code,
    columns: g.columns,
    font: g.font,
    size: g.size,
    grid: g.grid.map(({ value, available }, i) => ({
      value,
      available,
      used: g.done.includes(i),
    })),
    face: currentFace(g),
    play: g.play,
    now: Date.now(),
    ...(role === "host" && {
      display: g.display,
      canUndo: !!g.undo,
      answer: phase === "question" ? g.grid[index].answer : undefined,
    }),
  };
}
