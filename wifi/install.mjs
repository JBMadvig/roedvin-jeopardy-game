// One-time Mac setup. Only the standalone helper is copied into Application Support.
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const action = process.argv[2];
if (
  process.platform !== "darwin" ||
  !process.getuid() ||
  !["install", "remove"].includes(action)
)
  throw new Error(
    "Run Install Wi-Fi.command or Remove Wi-Fi.command as your normal Mac user.",
  );
process.umask(0o077);
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const label = "dk.roedvin.quiz.wifi";
const domain = "gui/" + process.getuid();
const library = join(homedir(), "Library");
const agents = join(library, "LaunchAgents");
const folder = join(library, "Application Support", "Roedvin Quiz", "WiFi");
const helper = join(folder, "helper.mjs");
const key = join(folder, "key");
const plist = join(agents, label + ".plist");
const env = ".wifi.env";
const launchctl = "/bin/launchctl";

function writePrivate(path, contents) {
  const temp = path + "." + randomUUID();
  writeFileSync(temp, contents, { mode: 0o600, flag: "wx" });
  renameSync(temp, path);
}
function unload() {
  if (
    existsSync(plist) &&
    spawnSync(launchctl, ["print", domain + "/" + label], { stdio: "ignore" })
      .status === 0
  )
    execFileSync(launchctl, ["bootout", domain + "/" + label]);
}
function xml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function compose(args) {
  const endpoint =
    process.env.DOCKER_HOST ||
    execFileSync(
      "docker",
      ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
      { encoding: "utf8" },
    ).trim();
  if (!endpoint.startsWith("unix:///"))
    throw new Error("Use local Docker Desktop.");
  execFileSync(
    "docker",
    ["compose", "-f", "compose.yaml", "up", "-d", "--wait", ...args],
    {
      stdio: "inherit",
      env: { ...process.env, QUIZ_BIND: "127.0.0.1" },
    },
  );
}
if (
  existsSync(env) &&
  !/^QUIZ_WIFI_KEY=[a-f0-9]{64}\n?$/.test(readFileSync(env, "utf8"))
)
  throw new Error(
    "Unexpected .wifi.env contents. Check the file before continuing.",
  );

if (action === "remove") {
  unload();
  for (const file of [plist, helper, key, env])
    if (existsSync(file)) unlinkSync(file);
  console.log("Wi-Fi helper removed. Refreshing the local game service…");
  compose(["--no-deps", "game"]);
} else {
  if (import.meta.main !== true) throw new Error("Use Node 24.2 or newer.");
  if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0)
    throw new Error(
      "Start Docker Desktop and run Install Wi-Fi.command again.",
    );
  mkdirSync(agents, { recursive: true });
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const secret = randomBytes(32).toString("hex");
  unload();
  writePrivate(env, "QUIZ_WIFI_KEY=" + secret + "\n");
  writePrivate(key, secret);
  writePrivate(helper, readFileSync(new URL("./helper.mjs", import.meta.url)));
  writePrivate(
    plist,
    `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key>
  <array><string>${xml(process.execPath)}</string><string>${xml(helper)}</string></array>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>15</integer>
</dict>
</plist>
`,
  );
  execFileSync("/usr/bin/plutil", ["-lint", plist]);
  compose(["--build"]);
  execFileSync(launchctl, ["bootstrap", domain, plist]);
  console.log(
    "Wi-Fi helper installed. Sharing starts off. Open http://localhost:8787",
  );
}
