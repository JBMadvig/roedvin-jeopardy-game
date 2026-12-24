// Runs as the signed-in macOS user. No Docker API, shell or inbound control port.
import { execFileSync } from "node:child_process";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, connect, BlockList } from "node:net";
import { networkInterfaces } from "node:os";

function system(program, args) {
  return execFileSync("/usr/sbin/" + program, args, {
    encoding: "utf8",
    timeout: 1500,
    stdio: ["ignore", "pipe", "ignore"],
  });
}
export function macWifi() {
  try {
    const device = system("networksetup", ["-listallhardwareports"]).match(
      /Hardware Port: (?:Wi-Fi|AirPort)\s+Device: (en\d+)/,
    )?.[1];
    if (!device) return null;
    const entry = networkInterfaces()[device]?.find(
      (item) => item.family === "IPv4" && !item.internal,
    );
    if (
      !entry?.cidr ||
      !/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(entry.address)
    )
      return null;
    // Keep network identity in memory only. Never send SSID or BSSID to the game.
    const network = system("ipconfig", ["getsummary", device])
      .split("\n")
      .filter((line) => /^\s*(?:NetworkID|SSID|BSSID|Router)\s*:/.test(line))
      .join("\n");
    // A gateway address alone cannot distinguish two networks.
    if (!/^\s*(?:NetworkID|SSID|BSSID)\s*:\s*\S/m.test(network)) return null;
    return {
      ip: entry.address,
      prefix: Number(entry.cidr.split("/")[1]),
      network,
    };
  } catch {
    return null;
  }
}

export function relay({ network = macWifi, guestPort = 18787, notify }) {
  let listener, watch;
  const connections = new Set();
  function stop(reason) {
    clearInterval(watch);
    listener?.close();
    listener = null;
    for (const socket of connections) socket.destroy();
    notify({ state: "off", reason });
  }
  function start() {
    if (listener) return;
    const initial = network();
    if (!initial) return stop("noWifi");
    const { ip, prefix } = initial;
    const subnet = new BlockList();
    subnet.addSubnet(ip, prefix);
    const server = (listener = createServer((client) => {
      if (!subnet.check(client.remoteAddress)) return client.destroy();
      const upstream = connect(guestPort, "127.0.0.1");
      for (const s of [client, upstream]) {
        connections.add(s);
        s.on("error", () => s.destroy());
        s.on("close", () => {
          connections.delete(s);
          (s === client ? upstream : client).destroy();
        });
      }
      client.pipe(upstream).pipe(client);
    }));
    server.maxConnections = 256;
    server.on("error", (error) => {
      if (listener === server)
        stop(error.code === "EADDRINUSE" ? "portBusy" : "failed");
    });
    server.listen(8789, ip, async () => {
      try {
        const response = await fetch("http://" + ip + ":8789/check", {
          method: "HEAD",
          redirect: "error",
          signal: AbortSignal.timeout(3000),
        });
        if (listener !== server) return;
        if (!response.ok || response.headers.get("x-quiz-guest") !== "1")
          return stop("failed");
        const expires = Date.now() + 8 * 3600000;
        let last = Date.now();
        watch = setInterval(() => {
          const now = Date.now();
          if (now >= expires) return stop("expired");
          // Fail closed after sleep or an interface, address or Wi-Fi identity change.
          if (
            now - last > 15000 ||
            JSON.stringify(network()) !== JSON.stringify(initial)
          )
            return stop("changed");
          last = now;
        }, 3000);
        notify({ state: "on", ip });
      } catch {
        if (listener === server) stop("failed");
      }
    });
  }
  return { start, stop };
}

export function run({
  key,
  gamePort = 8787,
  guestPort = 18787,
  network = macWifi,
}) {
  let current,
    retry,
    closed = false;
  const proof = (role, nonce) =>
    createHmac("sha256", key)
      .update(role + ":" + nonce)
      .digest("hex");
  function pair() {
    const socket = (current = new WebSocket(
      "ws://127.0.0.1:" + gamePort + "/game/socket",
    ));
    const send = (data) => {
      if (socket.readyState === 1) socket.send(JSON.stringify(data));
    };
    const share = relay({
      guestPort,
      network,
      notify: (state) => send({ type: "status", ...state }),
    });
    const nonce = randomUUID();
    let verified = false,
      paired = false;
    let deadline = setTimeout(() => socket.close(), 6000);
    function heartbeat() {
      clearTimeout(deadline);
      deadline = setTimeout(() => {
        share.stop();
        socket.close();
      }, 15000);
    }
    socket.onopen = () => send({ role: "helper", nonce });
    socket.onmessage = (event) => {
      try {
        const m = JSON.parse(event.data);
        if (!verified) {
          if (
            typeof m.challenge !== "string" ||
            typeof m.answer !== "string" ||
            !timingSafeEqual(
              Buffer.from(m.answer),
              Buffer.from(proof("server", nonce)),
            )
          )
            return socket.close();
          verified = true;
          send({ answer: proof("helper", m.challenge) });
        } else if (!paired && m.paired === true) {
          paired = true;
          heartbeat();
        } else if (paired && m.type === "heartbeat") {
          heartbeat();
        } else if (
          paired &&
          m.type === "wifi" &&
          typeof m.enabled === "boolean"
        ) {
          if (m.enabled) share.start();
          else share.stop();
        } else socket.close();
      } catch {
        socket.close();
      }
    };
    socket.onclose = () => {
      clearTimeout(deadline);
      share.stop();
      if (!closed) retry = setTimeout(pair, 5000);
    };
  }
  pair();
  return () => {
    closed = true;
    clearTimeout(retry);
    current.close();
  };
}

if (import.meta.main) {
  const key = readFileSync(new URL("./key", import.meta.url), "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(key))
    throw new Error("Reinstall the Rødvin Quiz Wi-Fi helper.");
  run({ key });
}
