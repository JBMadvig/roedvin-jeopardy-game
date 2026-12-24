import { createServer } from "node:http";
import { randomInt } from "node:crypto";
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
  "SELECT code,board FROM games WHERE owner = ? ORDER BY updated DESC",
);
const prune = db.prepare(
  "DELETE FROM games WHERE updated < ? AND json_extract(state,'$.phase') = 'finished'",
);
function load(code) {
  check(typeof code === "string");
  const row = read.get(code);
  check(row, "missing");
  return JSON.parse(row.state);
}

function save(g) {
  write.run(g.code, g.owner, g.board, JSON.stringify(g), Date.now());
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

async function stream(req, res, code, secret, id, file) {
  const g = load(code);
  const asset = id + "/" + file;
  check(secret === g.display && currentFace(g)?.asset === asset);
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
      return res.end(
        JSON.stringify(
          list.all(owner).filter((r) => load(r.code).phase !== "finished"),
        ),
      );
    }
    const match = req.url.match(/^\/game\/rooms\/([a-z0-9]{15})$/);
    check(req.method === "POST" && match);
    const board = await pocket("boards/records/" + match[1], token);
    let code;
    do {
      code = String(randomInt(100000, 1000000));
    } while (read.get(code));
    const g = createGame(board, owner, code);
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

function broadcast(g, event) {
  const views = new Map();
  for (const client of sockets.clients) {
    if (client.code !== g.code) continue;
    if (
      client.role === "player" &&
      !g.players.some((p) => p.id === client.id)
    ) {
      send(client, { error: "removed" });
      client.close();
      continue;
    }
    if (!views.has(client.role)) views.set(client.role, view(g, client.role));
    send(client, {
      state: views.get(client.role),
      event,
      origin: process.env.QUIZ_ORIGIN,
    });
  }
}

async function connect(client, m) {
  check(["host", "player", "display"].includes(m.role));
  const owner = m.role === "host" && (await account(m.token));
  const g = load(m.code);
  if (m.role === "host") check(owner === g.owner, "login");
  if (m.role === "display") check(g.display === m.token, "missing");
  if (m.role === "player") {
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

sockets.on("connection", (client, req) => {
  client.alive = true;
  client.on("pong", () => (client.alive = true));
  client.on("error", () => client.terminate());
  if (
    req.headers.origin &&
    URL.parse(req.headers.origin)?.host !== req.headers.host
  )
    return client.close();
  let connecting = false;
  client.on("message", async (data) => {
    try {
      const m = JSON.parse(data);
      if (!client.code) {
        if (connecting) return;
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
      if (client.role === "host") host(g, m);
      else if (
        client.role !== "player" ||
        m.type !== "buzz" ||
        !buzz(g, client.id, m.epoch)
      )
        return;
      save(g);
      broadcast(g, m.type);
    } catch (e) {
      const known = ["login", "closed", "full", "taken", "missing", "removed"];
      send(client, {
        error: known.includes(e.message) ? e.message : "invalid",
      });
    }
  });
});

setInterval(() => {
  for (const client of sockets.clients) {
    if (!client.alive) client.terminate();
    else {
      client.alive = false;
      client.ping();
    }
  }
}, 15000).unref();
server.listen(3000);

// Docker sends SIGTERM on restart. Each accepted command is already committed.
process.on("SIGTERM", () => {
  for (const client of sockets.clients) client.terminate();
  server.close(() => db.close());
  server.closeAllConnections();
});
