import { tvStream } from "./tv-stream.js";
import { tvPairing } from "./tv.js";
import { wifiController } from "./wifi.js";
import { createServer } from "node:http";
import { checkUploads, readiness } from "./readiness.js";
import { randomInt, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { WebSocketServer } from "ws";
import {
  buzz,
  check,
  createGame,
  currentFace,
  host,
  join,
  rehearse,
  view,
} from "./rules.js";

const pb = process.env.POCKETBASE || "http://pb:8090";
const db = new DatabaseSync(process.env.QUIZ_DB || "/data/games.db");
db.exec(`CREATE TABLE IF NOT EXISTS games (
  code TEXT PRIMARY KEY, owner TEXT, board TEXT, state TEXT, updated INTEGER
)`);
const read = db.prepare("SELECT state FROM games WHERE code = ?");
const write = db.prepare("INSERT OR REPLACE INTO games VALUES (?, ?, ?, ?, ?)");
const list = db.prepare(
  "SELECT code,board FROM games WHERE owner = ? AND json_extract(state,'$.phase') != 'finished' ORDER BY updated DESC",
);
const deleteRooms = db.prepare(
  "DELETE FROM games WHERE owner = ? AND board = ? AND code IN (SELECT value FROM json_each(?))",
);
const prune = db.prepare(
  "DELETE FROM games WHERE updated < ? AND json_extract(state,'$.phase') = 'finished'",
);
// Practice sessions never reach the live game database or Resume list.
const rehearsals = new Map();
function load(code) {
  check(typeof code === "string");
  if (rehearsals.has(code)) return structuredClone(rehearsals.get(code).game);
  const row = read.get(code);
  check(row, "missing");
  return JSON.parse(row.state);
}

const returns = new Map();
function cancelReturn(code) {
  clearTimeout(returns.get(code));
  returns.delete(code);
}
// Keep the transition authoritative even if the host tab sleeps or disconnects.
function scheduleReturn({ code, phase, deadline }) {
  cancelReturn(code);
  if (phase !== "answer" || !deadline) return;
  const timer = setTimeout(
    () => {
      returns.delete(code);
      const game = load(code);
      if (game.phase !== "answer" || game.deadline !== deadline) return;
      if (Date.now() < deadline) return scheduleReturn(game);
      host(game, { type: "continue" });
      save(game);
      broadcast(game, "continue");
    },
    Math.max(0, deadline - Date.now()),
  );
  returns.set(code, timer);
}

function save(g) {
  if (g.rehearsal) {
    rehearsals.set(g.code, { game: g, updated: Date.now() });
  } else {
    write.run(g.code, g.owner, g.board, JSON.stringify(g), Date.now());
  }
  scheduleReturn(g);
}

async function pocket(path, token, method = "GET") {
  check(typeof token === "string" && token.length, "login");
  const response = await fetch(pb + "/api/collections/" + path, {
    method,
    headers: { authorization: token, XQuizHost: "1" },
    signal: AbortSignal.timeout(6000),
  });
  check(response.ok, "login");
  return response.json();
}

async function account(token) {
  return (await pocket("users/auth-refresh", token, "POST")).record.id;
}

async function removeSessions(req, owner, board) {
  let body = "";
  for await (const chunk of req) {
    check(body.length + chunk.length <= 65536);
    body += chunk;
  }
  const { codes } = JSON.parse(body);
  check(Array.isArray(codes) && codes.length);
  // Only remove the exact set the host confirmed, even if a new game has started.
  const available = new Set(
    list.all(owner).filter((room) => room.board === board).map((room) => room.code),
  );
  check(codes.every((code) => available.has(code)));
  deleteRooms.run(owner, board, JSON.stringify(codes));
  const removed = new Set(codes);
  for (const code of removed) cancelReturn(code);
  for (const client of clients) {
    if (!removed.has(client.code)) continue;
    client.code = undefined;
    send(client, { error: "missing" });
    client.close();
  }
}

async function stream(req, res, code, secret, id, file) {
  const g = load(code);
  const asset = id + "/" + file;
  const shown = secret === g.display && currentFace(g)?.asset === asset;
  const preview =
    secret === g.preview &&
    g.phase === "question" &&
    g.grid[g.index].answer.asset === asset;
  check(shown || preview);
  const headers = { XQuizBoard: g.board };
  if (req.headers.range) headers.range = req.headers.range;
  const source = await fetch(pb + "/api/files/assets/" + asset, {
    headers,
    method: req.method,
  });
  for (const key of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
  ]) {
    if (source.headers.has(key)) res.setHeader(key, source.headers.get(key));
  }
  res.writeHead(source.status);
  if (!source.body) return res.end();
  await pipeline(Readable.fromWeb(source.body), res);
}

const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    if (req.url === "/game/tv") {
      return await tvStream(req, res, (client, hello) => {
        track(client);
        return connect(client, hello);
      });
    }
    const file = req.url.match(
      /^\/game\/media\/(\d{6})\/([a-f0-9-]+)\/([a-z0-9]{15})\/([\w.-]+)$/i,
    );
    if (file && ["GET", "HEAD"].includes(req.method))
      return await stream(req, res, ...file.slice(1));
    const token = req.headers.authorization;
    const owner = await account(token);
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/game/rooms" && req.method === "GET") {
      prune.run(Date.now() - 86400000);
      return res.end(JSON.stringify(list.all(owner)));
    }
    const match = req.url.match(/^\/game\/(rooms|rehearsals)\/([a-z0-9]{15})$/);
    if (req.method === "DELETE" && match?.[1] === "rooms") {
      await removeSessions(req, owner, match[2]);
      return res.writeHead(204).end();
    }
    check(req.method === "POST" && match);
    const board = await pocket("boards/records/" + match[2], token);
    let code;
    do {
      code = String(randomInt(100000, 1000000));
    } while (read.get(code) || rehearsals.has(code));
    const g = createGame(board, owner, code);
    if (match[1] === "rehearsals") rehearse(g);
    save(g);
    res.end(JSON.stringify({ code }));
  } catch (error) {
    if (res.headersSent) return res.destroy();
    res.writeHead(error.message === "login" ? 401 : 400);
    res.end(
      JSON.stringify({
        error: error.message === "empty" ? "empty" : "invalid",
      }),
    );
  }
});

const sockets = new WebSocketServer({
  server,
  path: "/game/socket",
  maxPayload: 8192,
});
function send(client, data) {
  if (client.readyState === 1) client.send(JSON.stringify(data));
}

const tv = tvPairing(send);
// Include read-only HTTP screens in all room broadcasts and revocations.
const clients = new Set();
const wifi = wifiController(clients, send);

function broadcast(g, event) {
  if (g.phase === "finished" && (event === "continue" || event === "skip"))
    event = "finish";
  const online = new Set();
  let screens = 0;
  for (const client of clients) {
    if (client.code !== g.code || client.readyState !== 1) continue;
    if (client.role === "player") online.add(client.id);
    if (client.role === "display") screens++;
  }
  const views = new Map();
  for (const client of clients) {
    if (client.code !== g.code) continue;
    if (
      client.role === "player" &&
      !g.players.some((p) => p.id === client.id)
    ) {
      send(client, { error: "removed" });
      client.close();
      continue;
    }
    if (!views.has(client.role)) {
      const state = view(g, client.role);
      if (client.role === "host") {
        state.screens = screens;
        for (const p of state.players)
          p.online = g.rehearsal || online.has(p.id);
      }
      views.set(client.role, state);
    }
    send(client, {
      state: views.get(client.role),
      event,
      ...wifi.info(client),
    });
  }
}

// A short-lived setup link can only register a device and send a test pulse.
const checks = new Map();
function reportCheck(test) {
  send(test.host, { devices: test.probes.size, pulses: test.pulses });
}
async function connect(client, m) {
  if (client.guest)
    check(["player", "display", "probe", "tv"].includes(m.role), "closed");
  if (m.role === "tv") {
    check(tv.wait(client), "full");
    return;
  }
  if (m.role === "setup") {
    check(typeof m.board === "string" && /^[a-z0-9]{15}$/.test(m.board));
    const owner = await account(m.token);
    const board = await pocket("boards/records/" + m.board, m.token);
    const unavailable = await checkUploads(board, pb);
    if (client.readyState !== 1) return;
    const key = randomUUID();
    const test = { key, host: client, probes: new Set(), pulses: 0 };
    checks.set(key, test);
    client.test = test;
    send(client, {
      report: readiness(board, owner, unavailable),
      key,
      ...wifi.info(client),
    });
    return;
  }
  if (m.role === "probe") {
    const test = checks.get(m.token);
    check(test, "missing");
    check(test.probes.size < 100, "full");
    client.test = test;
    test.probes.add(client);
    send(client, { ready: true });
    reportCheck(test);
    return;
  }
  check(["host", "player", "display"].includes(m.role));
  const owner = m.role === "host" && (await account(m.token));
  const g = load(m.code);
  if (m.role === "host") check(owner === g.owner, "login");
  if (m.role === "display") check(g.display === m.token, "missing");
  if (m.role === "player") {
    check(!g.rehearsal, "closed");
    const p = m.token ? g.players.find((p) => p.key === m.token) : join(g, m);
    check(p, "removed");
    if (!m.token) save(g);
    client.id = p.id;
    send(client, { id: p.id, key: p.key });
  }
  client.role = m.role;
  client.code = g.code;
  broadcast(g);
}

function track(client) {
  clients.add(client);
  client.on("close", () => {
    clients.delete(client);
    const test = client.test;
    if (test?.host === client) {
      checks.delete(test.key);
      for (const probe of test.probes) probe.close();
    } else if (test) {
      test.probes.delete(client);
      reportCheck(test);
    }
    if (
      ["player", "display"].includes(client.role) &&
      db.isOpen &&
      (rehearsals.has(client.code) || read.get(client.code))
    )
      broadcast(load(client.code));
  });
}

sockets.on("connection", (client, req) => {
  wifi.register(client, req);
  client.alive = true;
  client.on("pong", () => (client.alive = true));
  client.on("error", () => client.terminate());
  if (
    req.headers.origin &&
    URL.parse(req.headers.origin)?.host !== req.headers.host
  )
    return client.close();
  track(client);
  let connecting = false;
  client.on("message", async (data) => {
    if (client.readyState !== 1) return;
    try {
      const m = JSON.parse(data);
      if (connecting || client.role === "tv" || wifi.handle(client, m)) return;
      if (client.test) {
        const test = client.test;
        if (
          test.probes.has(client) &&
          m.type === "pulse" &&
          (!client.lastPulse || Date.now() - client.lastPulse >= 300)
        ) {
          client.lastPulse = Date.now();
          test.pulses++;
          send(client, { confirmed: true });
          reportCheck(test);
        }
        return;
      }
      if (!client.code) {
        connecting = true;
        try {
          await connect(client, m);
        } finally {
          connecting = false;
        }
        return;
      }
      // No await between receiving a command, deciding it and durably committing it.
      const g = load(client.code);
      if (client.role === "host" && m.type === "pairTV") {
        if (tv.pair(client, g, m.pin)) broadcast(g);
        return;
      }
      if (client.role === "host" && m.type === "disconnectTV") {
        // Revoke both the reconnect credential and access to current media.
        g.display = randomUUID();
        save(g);
        for (const screen of clients) {
          if (screen.role !== "display" || screen.code !== g.code) continue;
          send(screen, { tvDisconnected: true });
          screen.close();
        }
        broadcast(g);
        return;
      }
      // A manual Continue may arrive just after the server advanced the card.
      if (
        client.role === "host" &&
        m.type === "continue" &&
        m.epoch !== undefined &&
        m.epoch !== g.epoch
      )
        return;
      if (client.role === "host") host(g, m);
      else if (
        client.role !== "player" ||
        m.type !== "buzz" ||
        !buzz(g, client.id, m.epoch)
      )
        return;
      save(g);
      broadcast(g, m.type === "simulate" ? "buzz" : m.type);
    } catch (e) {
      const known = ["login", "closed", "full", "taken", "missing", "removed"];
      send(client, {
        error: known.includes(e.message) ? e.message : "invalid",
      });
    }
  });
});

setInterval(() => {
  const active = new Set([...clients].map((c) => c.code));
  for (const [code, r] of rehearsals) {
    if (!active.has(code) && Date.now() - r.updated > 3600000)
      rehearsals.delete(code);
  }
  for (const client of sockets.clients) {
    if (!client.alive) client.terminate();
    else {
      client.alive = false;
      client.ping();
    }
  }
}, 15000).unref();
// Restore outstanding deadlines after a restart, including already due returns.
for (const row of db
  .prepare(
    "SELECT state FROM games WHERE json_extract(state,'$.phase') = 'answer' AND json_extract(state,'$.deadline') IS NOT NULL",
  )
  .iterate()) {
  scheduleReturn(JSON.parse(row.state));
}
server.listen(3000);

// Docker sends SIGTERM on restart. Each accepted command is already committed.
process.on("SIGTERM", () => {
  for (const timer of returns.values()) clearTimeout(timer);
  for (const client of sockets.clients) client.terminate();
  server.close(() => db.close());
  server.closeAllConnections();
});
