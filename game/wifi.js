import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { isIPv4 } from "node:net";

// Both sides prove possession of the per-install key without transmitting it.
function proof(key, role, nonce) {
  return createHmac("sha256", key)
    .update(role + ":" + nonce)
    .digest("hex");
}
function valid(value, expected) {
  return (
    typeof value === "string" &&
    /^[a-f0-9]{64}$/.test(value) &&
    timingSafeEqual(Buffer.from(value), Buffer.from(expected))
  );
}

export function wifiController(clients, send) {
  const localPort = process.env.QUIZ_LOCAL_PORT || "8787";
  const hosts = new Set(["localhost:" + localPort, "127.0.0.1:" + localPort]);
  const key = process.env.QUIZ_WIFI_KEY;
  const enabled =
    !process.env.QUIZ_ORIGIN && process.env.QUIZ_BIND === "127.0.0.1";
  let helper, address, timeout;
  let status = { state: "unavailable" };
  const origin = () => address || process.env.QUIZ_ORIGIN;
  function info(client) {
    const control =
      client.localControl &&
      (client.role === "host" || client.test?.host === client);
    return { origin: origin(), wifi: control ? status : undefined };
  }
  function update(next, ip) {
    clearTimeout(timeout);
    status = next;
    address = ip ? "http://" + ip + ":8789" : undefined;
    for (const c of clients) {
      if (c.role === "host" || c.role === "display" || c.test?.host === c)
        send(c, { network: true, ...info(c) });
    }
  }
  function register(client, req) {
    client.guest = req.headers["x-quiz-guest"] === "1";
    const local = enabled && !client.guest && hosts.has(req.headers.host);
    client.localControl =
      local && req.headers.origin === "http://" + req.headers.host;
    client.canPair = local && !req.headers.origin && key?.length === 64;
    client.on("close", () => {
      if (client === helper) {
        helper = undefined;
        update({ state: "unavailable" });
      }
    });
  }
  function handle(client, m) {
    if (client === helper) {
      if (m.type !== "status") return true;
      if (m.state === "on" && isIPv4(m.ip)) update({ state: "on" }, m.ip);
      else if (m.state === "off") update({ state: "off", reason: m.reason });
      else client.close();
      return true;
    }
    if (client.challenge) {
      if (helper || !valid(m.answer, proof(key, "helper", client.challenge))) {
        client.close();
        return true;
      }
      delete client.challenge;
      helper = client;
      // Let the relay close even if Docker freezes without closing the socket.
      const heartbeat = setInterval(
        () => send(client, { type: "heartbeat" }),
        5000,
      );
      client.once("close", () => clearInterval(heartbeat));
      console.log("Wi-Fi helper connected. Sharing off.");
      update({ state: "off" });
      send(client, { paired: true });
      return true;
    }
    if (m.role === "helper") {
      if (
        !client.canPair ||
        helper ||
        client.code ||
        client.test ||
        typeof m.nonce !== "string" ||
        m.nonce.length !== 36
      ) {
        client.close();
        return true;
      }
      client.challenge = randomUUID();
      send(client, {
        challenge: client.challenge,
        answer: proof(key, "server", m.nonce),
      });
      return true;
    }
    if (m.type !== "wifi") return false;
    if (
      !info(client).wifi ||
      !helper ||
      typeof m.enabled !== "boolean" ||
      status.state === "busy" ||
      m.enabled === (status.state === "on")
    )
      return true;
    update({ state: "busy" }, address ? new URL(address).hostname : undefined);
    send(helper, { type: "wifi", enabled: m.enabled });
    timeout = setTimeout(() => helper?.terminate(), 12000);
    return true;
  }
  return { register, handle, info };
}
