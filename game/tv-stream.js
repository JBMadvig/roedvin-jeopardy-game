import { EventEmitter } from "node:events";
import { check } from "./rules.js";

// One read-only subscription per request. Keep the display credential in the
// POST body and reuse the exact same PIN lifecycle and display view as sockets.
export async function tvStream(req, res, subscribe) {
  check(
    req.method === "POST" && req.headers["content-type"] === "application/json",
  );
  check(
    !req.headers.origin ||
      URL.parse(req.headers.origin)?.host === req.headers.host,
  );
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    check(body.length <= 512);
  }
  const hello = JSON.parse(body);
  check(hello.role === "tv" || hello.role === "display");
  if (res.destroyed) return;
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });

  const client = new EventEmitter();
  client.guest = true;
  client.readyState = 1;
  client.send = (json) => res.write("data: " + json + "\n\n");
  client.close = () => {
    client.readyState = 3;
    res.end();
  };
  const keepAlive = setInterval(() => res.write(": ping\n\n"), 10000);
  res.once("close", () => {
    clearInterval(keepAlive);
    client.readyState = 3;
    client.emit("close");
  });
  try {
    await subscribe(client, hello);
  } catch (error) {
    client.send(
      JSON.stringify({ error: error.message === "full" ? "full" : "missing" }),
    );
    client.close();
  }
}
