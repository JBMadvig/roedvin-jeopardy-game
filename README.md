# Rødvin Quiz

A bilingual party quiz with a private host screen, a big-screen display and phone buzzers. Accounts and boards live in PocketBase. A single Node.js process arbitrates live games. Caddy serves the Angular build and proxies both backends.

## Run on your laptop

Use Docker Compose with support for `!override`. Start Docker Desktop and run:

```sh
docker compose up -d --build
```

Open [localhost:8787](http://localhost:8787). Choose **Host a quiz → New here? Create an account**. Registration is open to anyone who can reach the site. No PocketBase setup or administrator account is required.

## Play over Wi-Fi

Connect the laptop, TV and phones to the same trusted Wi-Fi. On a Mac run this once at the venue and again if the Wi-Fi address changes:

```sh
./scripts/wifi.sh
```

This keeps localhost for hosting and adds the laptop’s Wi-Fi address for TV and player links. To select the address yourself, use `QUIZ_IP=192.168.1.25 ./scripts/wifi.sh` with your own address. Keep the laptop awake. Allow inbound TCP 8787 on the private network. Guest networks that isolate clients will prevent phones reaching the game.

Local mode uses **unencrypted HTTP** to avoid certificate prompts on guests’ phones. Log in on localhost. Use public HTTPS mode on untrusted networks. Run `docker compose up -d` to return to localhost only. Build and test before leaving home. Uploaded media, fonts, sound effects and QR generation work locally. External links and YouTube require internet access.

1. Choose **New board**. Set categories, rows and columns. Drag category handles to move columns or drag one card onto another to swap them. The editor supports 1–12 rows and columns.
2. Click a card. Give each side text, one media item or both. **Apply card** updates the draft. **Save** persists the board. A point override of 0 uses the row value. Empty questions are unavailable.
3. **Settings** controls typeface, size, scoring, retries, buzzer opening and sharing. Public boards appear under **Community** for other signed-in creators. They can read answers and present a fresh session. Only the owner can edit or delete.
4. **Present** creates a fresh session. Use **Live board** on a second screen or copy the TV link to another device. Keep the host tab private. Anyone with the TV link can watch. Click the TV’s fullscreen or sound control before play to allow audio.
5. **Invite** shows the QR code, link and six-digit game code. Adjust the player limit (1–100) and select **Apply**. **Start game** closes invitations. Reopen them for late arrivals.
6. Select a card. Players answer out loud. The first valid buzz received by the server wins. Network delays can affect arrival order. By default a wrong answer costs nothing and locks that player out for that card. Correct awards points and flips the card. The host can also unlock, reveal, skip, adjust scores, undo the last scoring decision and reopen a used card. Reopening retains earlier scores.
7. Choose **End game** to show the final ranking. Ties share a rank. Play again by presenting the board anew.

## Media

Uploads are scoped to a board, up to 250 MiB each. Use browser-compatible files such as JPEG, PNG, GIF, WebP, MP4, WebM, MP3 or WAV. Native audio and video request metadata on opening the card and support HTTP byte ranges. For external media use direct HTTPS URLs that permit embedding and seeking. YouTube links use the [YouTube iframe player](https://developers.google.com/youtube/iframe_api_reference). Some videos disallow embeds.

Clip times are in seconds. End 0 means the end of the file. The host controls playback, replay and absolute seeking. The TV plays sound and the host preview is muted. Playback is synchronized by position and elapsed server time, with normal network and buffering delays.

## Persistence

Use **Resume** on the board to continue a session. Phones reconnect in the same browser on the same origin. Clearing browser data loses that player’s key. The host can remove a player and invite them again. A session snapshots the board layout and questions when created. Uploaded files still belong to the board, so deleting the board removes its media.

Docker volumes `pb_data` (accounts, boards, uploads), `games` (live SQLite snapshots) and `caddy_data` (certificates) survive restarts. Stop the stack before backing up these volumes. **Do not run `docker compose down -v` on your game** unless you intend to erase them. Finished games leave the resume list immediately and are pruned on a subsequent room listing after 24 hours.

## Public hosting

Point your domain at a host with ports 80 and 443 available. Caddy handles HTTPS. Keep both backend ports internal. Open registration also permits file uploads, so monitor disk space and restrict access at the network edge if needed.

```sh
QUIZ_DOMAIN=quiz.example.org docker compose -f compose.yaml -f compose.public.yaml up -d --build
```

## Checks

Use Node 24, npm and Google Chrome. The browser test creates a temporary Compose project on localhost:8788, restarts its game service and removes its own volumes.

```sh
(cd game && npm ci && npm test)
(cd web && npm ci && npm run build)
./scripts/test.sh
```

The Angular UI takes visual cues from [Neobrutalism](https://www.neobrutalism.dev/). It uses local Space Grotesk and Bowlby One SC fonts, original SVG artwork and four effects generated with Sound.
