# Rødvin Quiz

A bilingual party quiz with a private host screen, a big-screen display and phone buzzers. Accounts and boards live in PocketBase. A single Node.js process arbitrates live games. Caddy serves the Angular build and proxies both backends.

## Run on your laptop

Use Docker Compose with support for `!override`. Start Docker Desktop and run:

```sh
docker compose up -d --build
```

Open [localhost:8787](http://localhost:8787). Choose **Host a quiz → New here? Create an account**. Registration is open to anyone who can reach the site. No PocketBase setup or administrator account is required.

## Play over Wi-Fi

On a Mac with Node 24.2+ and Docker Desktop running, double-click [Install Wi-Fi.command](Install%20Wi-Fi.command) in Finder once. It builds the local app, installs a helper for your macOS user and starts with sharing off. Use the same installer to update the helper or repair it after changing Node installations. Installing restarts services, so do this before hosting.

1. Connect the Mac, phones and TV to the same trusted private Wi-Fi. On [localhost](http://localhost:8787) choose **Present → Phone & TV check → Share over Wi-Fi**. The spinner changes to a green check when the guest page responds locally.
2. Scan the QR below the switch and send a test buzz. This verifies the actual network path. Keep the laptop awake. Client isolation or a firewall blocking incoming TCP 8789 can prevent access. Follow your workplace network policy.
3. Choose **Present → Invite** to show the separate player QR. The host can also change sharing from the room toolbar. **Turn it off when done**. The switch affects all rooms on this Mac and disconnects guest devices when turned off. Leaving setup ends the device check but keeps sharing available for the game.

**Local sharing uses unencrypted HTTP.** The [helper](wifi/helper.mjs) listens on the private Wi-Fi IPv4 address on port 8789 only while sharing. It allows same-subnet clients to reach the guest site through a separate loopback port (18787). Login, board APIs and host controls stay on localhost:8787. Sharing shuts down after eight hours, on detected network changes, after an extended sleep or on loss of the local game connection. Check the network before enabling it again. Uploaded media, fonts, sound effects and QR generation work locally. External links and YouTube require internet access.

The installer registers `dk.roedvin.quiz.wifi` under `~/Library/LaunchAgents` and copies the helper and a private key into `~/Library/Application Support/Roedvin Quiz/WiFi`. It also creates a matching gitignored `.wifi.env` for the game service. Keep these keys and Docker configuration output private. The user agent starts at login, connects only to the local game for commands and needs no administrator privileges or Docker socket. Double-click [Remove Wi-Fi.command](Remove%20Wi-Fi.command) to unload it, delete these files and refresh the game service. Board and game volumes are preserved.

**Legacy mode** — `./scripts/wifi.sh` (or `QUIZ_IP=192.168.1.25 ./scripts/wifi.sh`) publishes the entire app including registration to the selected address on port 8787 and disables the switch. Use `docker compose up -d` to restore the default local bindings. Public HTTPS deployment also disables local controls.

## Connect a TV

In a live room or rehearsal choose **Connect TV**. For a Smart TV on the same trusted Wi-Fi, enable sharing first. Open the short address shown in the dialog in the TV browser (for example `http://192.168.1.25:8789/tv` or `https://quiz.example.org/tv` on a public server). Enter the four digits shown on the TV on the host screen and select **Connect**. The code changes every two minutes. The TV can stay on `/tv` and reconnect in the same tab. Players still use the separate six-digit invitation.

For HDMI or AirPlay choose **Open live board** and move that tab to the other screen. Choose **TV connected → Disconnect** to revoke access for the room's displays. See [TV pairing and troubleshooting](docs/click-paths/host.md#connect-the-tv).

If the TV cannot establish a WebSocket, the display automatically tries a read-only HTTP stream. Leave the tab open during connection. The dedicated page has the tab title **Rødvin Quiz · TV**. If an older TV still shows the previous background alone, open the same address ending in `/tv?v=3` to bypass cached HTML. After eight seconds a startup failure shows help and available Tizen and Chromium versions. A TV that blocks session storage needs a new pairing after a refresh.

## Game night

Use **Present** before the event to check missing answers, files and internet dependencies. In Wi-Fi mode, scan the setup QR to verify a connection without joining. An owner or permitted creator can download a ZIP backup. Run the [physical playtest](docs/click-paths/setup.md#physical-playtest-for-another-day) with the actual phones and TV.

**Rehearse** opens a practice board with synthetic players. Jump to any question, simulate a buzz and use real scoring and playback controls. Reset the practice session anytime. It stays in memory, separate from saved games. The host can see card notes during play. Notes are included in exports and copies.

**Shortcuts** lists host keys. Use **P** to pause or resume and **R** to open a random remaining question. **Answer timer** starts after a winning buzz. It defaults to off and leaves scoring to the host when time runs out. **Auto-return** shows the answer for five seconds after **Correct**, **Reveal answer** or the last eligible player’s wrong answer. Change the delay per room, choose **Off** to wait for the host, or press **Continue** to advance early. Advancing past the last playable card ends a live game and shows final scores on all devices. Skipping that card ends the game immediately. If the last score went to the wrong player, the host can use **Undo score** on the results screen to restore the question and correct the decision.

Players who cannot retry appear in grey. Host and TV list the leader first and cross out completed categories. The TV marks skips and exhausted attempts with **×**. See [running a round](docs/click-paths/round.md).

## Bring your own questions

Use **Import** on My boards to try the [JSON example](docs/api/examples/import.json) or [CSV example](docs/api/examples/import.csv). Preview a file or pasted JSON and choose a new private board or append to an existing one. **Generate with AI** builds a prompt to copy to your chosen AI. The prompt requests local names with originals in parentheses when different. Include exact media filenames to match local files or use the optional follow-up prompt to find direct HTTPS images for answers.

Use **Duplicate** for an independent private copy or **Export** for JSON, CSV or ZIP. Only ZIP includes referenced uploads. **Trending templates** shows shared boards whose creators allow copies, ordered by recent positive ratings. See the [walkthrough](docs/click-paths/transfer.md) and [format and limits](docs/api/import-export.md).

## Media

Uploads are scoped to a board, up to 250 MiB each. Use browser-compatible files such as JPEG, PNG, GIF, WebP, MP4, WebM, MP3 or WAV. Native audio and video request metadata on opening the card and support HTTP byte ranges. For external media use direct HTTPS URLs that permit embedding and seeking. YouTube links use the [YouTube iframe player](https://developers.google.com/youtube/iframe_api_reference). Some videos disallow embeds.

Clip times are in seconds. End 0 means the end of the file. Press **Play** or **M** on the host to start a clip on the TV. The host preview stays muted. If a TV browser blocks sound, the quiz retries native video muted. Use **Unmute video** or **Enable playback** on the TV if prompted, then **Replay** on the host if you missed the start. The host controls playback, replay and absolute seeking. Playback is synchronized by position and elapsed server time, with normal network and buffering delays.

## Persistence

Expand **Resume (N)** on a board to continue by code or delete one or all listed sessions. Deleting sessions disconnects devices and erases their scores while keeping the board and uploads. Phones reconnect in the same browser on the same origin. Clearing browser data loses that player’s key. The host can remove a player and invite them again. A session snapshots the board layout and questions when created. Uploaded files still belong to the board, so deleting the board removes its media.

Docker volumes `pb_data` (accounts, boards, ratings, uploads), `games` (live SQLite snapshots) and `caddy_data` (certificates) survive restarts. Stop the stack before backing up these volumes. **Do not run `docker compose down -v` on your game** unless you intend to erase them. Finished games leave the resume list immediately and are pruned on a subsequent room listing after 24 hours.

## Public hosting

Point your domain at a host with ports 80 and 443 available. Caddy handles HTTPS. Keep both backend ports internal. Open registration also permits file uploads, so monitor disk space and restrict access at the network edge if needed.

```sh
QUIZ_DOMAIN=quiz.example.org docker compose -f compose.yaml -f compose.public.yaml up -d --build
```

## Checks

Use Node 24, npm and Google Chrome. The browser test creates a temporary Compose project on localhost:8788, exercises the helper with a simulated network on loopback ports 8789 and 18788, restarts its game service and removes its own volumes.

```sh
(cd game && npm ci && npm test)
(cd web && npm ci && npm run build)
./scripts/test.sh
```

Use `npm run build` for the TV-compatible production build. It disables Angular 22's final chunk optimization because that pass reintroduces optional chaining and logical assignments after downleveling. Caddy serves a separate, uncached HTML page on `/tv`. The second Angular build includes the same Room component and TV-specific polyfills. `build-tv.mjs` bundles it into one classic script without module loading or lazy imports. Chrome 69 for the main app and Chrome 56 for this script are best-effort syntax targets outside Angular's official support range. The CLI warning is expected. Test on the actual TV before game night.

The Angular UI takes visual cues from [Neobrutalism](https://www.neobrutalism.dev/). It uses local Space Grotesk and Bowlby One SC fonts, original SVG artwork and four effects generated with Sound.
