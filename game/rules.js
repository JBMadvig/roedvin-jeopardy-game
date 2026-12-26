import { randomUUID } from "node:crypto";

const defaultReturnSeconds = 5;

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
  const grid = cards.map(({ question, answer, points, notes }, index) => {
    const value = points || rows[Math.floor(index / columns.length)];
    check(Number.isInteger(value) && value > 0 && value <= 100000);
    return {
      question,
      answer,
      notes,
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
    preview: randomUUID(),
    columns,
    grid,
    rules,
    font,
    size,
    players: [],
    done: [],
    missed: [],
    phase: "lobby",
    seconds: 0,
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
  check(!g.paused && g.invite && g.phase !== "finished", "closed");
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
  delete g.deadline;
  delete g.held;
}

export function buzz(g, id, epoch) {
  if (
    g.phase !== "question" ||
    g.invite ||
    g.paused ||
    !g.open ||
    epoch !== g.epoch ||
    g.blocked.includes(id) ||
    !g.players.some((p) => p.id === id)
  )
    return false;
  gate(g, false);
  g.winner = id;
  if (g.seconds) g.deadline = Date.now() + g.seconds * 1000;
  return true;
}

// The response clock and automatic return run in mutually exclusive phases.
// Reuse the same deadline so pauses and invitations freeze either clock.
function startReturn(g) {
  const ms = (g.returnSeconds ?? defaultReturnSeconds) * 1000;
  delete g.held;
  delete g.deadline;
  if (!ms) return;
  if (g.invite) g.held = ms;
  else g.deadline = Date.now() + ms;
}

function finish(g) {
  // An older card's decision may still be undoable during play.
  if (g.phase === "answer" && g.undo?.state?.index === g.index)
    g.undo.final = true;
  else delete g.undo;
  g.phase = "finished";
  g.index = -1;
  g.invite = false;
  gate(g, false);
}

function canUndo(g) {
  return g.phase === "finished" ? !!g.undo?.final : !!g.undo;
}

function showAnswer(g) {
  gate(g, false);
  g.phase = "answer";
  playback(g);
  startReturn(g);
}

function resolveTurn(g, reopen) {
  if (g.players.length && g.players.every((p) => g.blocked.includes(p.id))) {
    g.missed.push(g.index);
    showAnswer(g);
  } else if (reopen) {
    gate(g, true);
  }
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
  const { index, phase, winner, open, blocked, done, missed, play } = g;
  g.undo = structuredClone({
    player: player.id,
    score: player.score,
    state: { index, phase, winner, open, blocked, done, missed, play },
  });
}

export function rehearse(g) {
  g.players = [];
  g.limit = 3;
  g.seconds = 0;
  delete g.resumePlay;
  g.done = [];
  g.missed = [];
  g.phase = "board";
  g.paused = false;
  delete g.pick;
  g.index = -1;
  g.blocked = [];
  delete g.play;
  delete g.undo;
  delete g.held;
  gate(g, false);
  g.invite = true;
  ["Alex", "Kim", "Sam"].forEach((name, avatar) => join(g, { name, avatar }));
  g.invite = false;
  g.rehearsal = true;
}

// Keep the responder and invalidate in-flight buzzes across a break.
function hold(g) {
  const now = Date.now();
  if (g.deadline) {
    g.held = Math.max(0, g.deadline - now);
    delete g.deadline;
  }
  if (g.play?.playing) {
    g.play.position += Math.max(0, now - g.play.at) / 1000;
    g.play.playing = false;
  }
  g.epoch++;
}

function release(g) {
  if (g.held !== undefined) {
    g.deadline = Date.now() + g.held;
    delete g.held;
  }
  g.epoch++;
}

export function host(g, m) {
  // Older saves recorded played cards without distinguishing skipped ones.
  g.missed ??= [];
  const question = g.phase === "question";
  const player = g.players.find((p) => p.id === m.id);
  if (g.rehearsal && m.type === "reset") return rehearse(g);
  if (g.phase === "finished")
    check(m.type === "undo" && canUndo(g) && m.epoch === g.epoch);
  if (m.type === "pause") {
    check(
      !g.invite &&
        g.phase !== "lobby" &&
        typeof m.paused === "boolean" &&
        !!g.paused !== m.paused,
    );
    g.paused = m.paused;
    if (g.paused) {
      g.resumePlay = !!g.play?.playing;
      hold(g);
    } else {
      release(g);
      if (g.resumePlay) {
        g.play.playing = true;
        g.play.at = Date.now();
      }
      delete g.resumePlay;
    }
    return;
  }
  check(!g.paused);
  if (g.invite)
    check(
      [
        "invite",
        "start",
        "remove",
        "finish",
        "timer",
        "returnTimer",
        "adjust",
      ].includes(m.type),
    );
  switch (m.type) {
    case "returnTimer":
    case "timer":
      check(Number.isInteger(m.seconds) && m.seconds >= 0 && m.seconds <= 120);
      if (m.type === "returnTimer") {
        g.returnSeconds = m.seconds;
        if (g.phase === "answer") startReturn(g);
      } else {
        check(!g.winner);
        g.seconds = m.seconds;
      }
      break;
    case "simulate":
      check(g.rehearsal && player && buzz(g, player.id, m.epoch));
      break;
    case "invite":
      check(!g.rehearsal);
      check(
        Number.isInteger(m.limit) &&
          m.limit >= Math.max(1, g.players.length) &&
          m.limit <= 100,
      );
      g.limit = m.limit;
      if (g.invite !== !!m.open) {
        g.invite = !!m.open;
        if (g.invite) hold(g);
        else release(g);
      }
      break;
    case "start":
      check(g.phase === "lobby");
      g.phase = "board";
      g.invite = false;
      break;
    case "category": {
      check(g.phase === "board");
      const open = [
        ...new Set(
          g.grid.flatMap((card, i) =>
            card.available && !g.done.includes(i) ? [i % g.columns.length] : [],
          ),
        ),
      ];
      check(open.length);
      g.pick = m.clear
        ? undefined
        : open[Math.floor(Math.random() * open.length)];
      break;
    }
    case "random": {
      check(g.phase === "board");
      const open = g.grid.flatMap((card, i) =>
        card.available &&
        !g.done.includes(i) &&
        (g.pick === undefined || g.pick === i % g.columns.length)
          ? [i]
          : [],
      );
      check(open.length);
      return host(g, {
        type: "select",
        index: open[Math.floor(Math.random() * open.length)],
      });
    }
    case "select":
      check(
        (g.phase === "board" || g.rehearsal) &&
          Number.isInteger(m.index) &&
          g.grid[m.index]?.available,
      );
      delete g.pick;
      g.index = m.index;
      g.done = g.done.filter((i) => i !== m.index);
      g.missed = g.missed.filter((i) => i !== m.index);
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
        resolveTurn(g, true);
      } else {
        responder.score += points;
        showAnswer(g);
      }
      break;
    }
    case "reveal":
      check(question);
      showAnswer(g);
      break;
    case "skip":
    case "continue":
      check(question || g.phase === "answer");
      if (question) g.missed.push(g.index);
      g.done.push(g.index);
      g.blocked = [];
      if (
        !g.rehearsal &&
        g.grid.every((card, i) => !card.available || g.done.includes(i))
      )
        return finish(g);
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
      delete g.pick;
      if (prev.state) {
        Object.assign(g, { missed: [] }, prev.state);
        delete g.deadline;
        if (g.winner && g.seconds) g.deadline = Date.now() + g.seconds * 1000;
        g.epoch++;
      }
      delete g.undo;
      break;
    }
    case "remove":
      check(player);
      g.players.splice(g.players.indexOf(player), 1);
      if (question) {
        g.blocked = g.blocked.filter((id) => id !== player.id);
        resolveTurn(g, g.winner === player.id);
      }
      delete g.undo;
      break;
    case "media":
      check(
        currentFace(g)?.kind && Number.isFinite(m.position) && m.position >= 0,
      );
      g.play = { playing: !!m.playing, position: m.position, at: Date.now() };
      break;
    case "finish":
      return finish(g);
    default:
      throw new Error("invalid");
  }
}

export function view(g, role) {
  const { title, phase, invite, limit, winner, open, blocked, epoch, index } =
    g;
  const remaining =
    g.held ?? (g.deadline ? Math.max(0, g.deadline - Date.now()) : undefined);
  const state = {
    title,
    phase,
    invite,
    limit,
    winner,
    paused: !!g.paused,
    rehearsal: !!g.rehearsal,
    remainingMs: phase === "question" ? remaining : undefined,
    open: open && !invite && !g.paused,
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
    pick: g.pick,
    columns: g.columns,
    font: g.font,
    size: g.size,
    grid: g.grid.map(({ value, available }, i) => ({
      value,
      available,
      used: g.done.includes(i),
      missed: g.missed?.includes(i) ?? false,
    })),
    face: currentFace(g),
    play: g.play,
    now: Date.now(),
    ...(role === "host" && {
      display: g.display,
      seconds: g.seconds || 0,
      returnSeconds: g.returnSeconds ?? defaultReturnSeconds,
      returnMs: phase === "answer" ? remaining : undefined,
      notes: phase === "question" ? g.grid[index].notes : undefined,
      board: g.board,
      preview: g.preview,
      canUndo: canUndo(g),
      answer: phase === "question" ? g.grid[index].answer : undefined,
    }),
  };
}
