# Games and WebSockets

The [game service](../../game/server.js) owns session state. [PocketBase boards](boards.md) provide the starting content. Saving a board leaves games already in progress unchanged.

## Find or create a session

Use the [creator's authorization header](README.md#authenticate-as-the-intended-creator) on these HTTP routes.

| Request | Result |
| --- | --- |
| `GET /game/rooms` | Array of `{code, board}` for this user's unfinished games, most recently updated first. Match both board ID and game code to resume. |
| `DELETE /game/rooms/<boardId>` | Send JSON `{"codes":["123456","234567"]}` with the exact unfinished sessions to delete. Returns HTTP 204 with no body. |
| `POST /game/rooms/<boardId>` | No body. Creates a fresh lobby and returns `{"code":"123456"}`. The caller must own the board or it must be shared. Play-only boards can be hosted without direct record access. |
| `POST /game/rehearsals/<boardId>` | Same access and response as live creation. Starts on the board with Alex, Kim and Sam simulated. No live invitations or real players. |

Keep the six-digit code as a string. There is no separate resume call. Connect to the existing code. Creating another room resets the starting state in a separate game. If creation times out, list rooms before retrying.

Only the session host can delete their sessions, including on a shared board. Use a nonempty array of code strings and a JSON body up to 64 KiB. If any session is missing, finished, a rehearsal, hosted by another account or on another board, the entire request fails with HTTP 400. Refresh the list before trying again. Deletion permanently removes those snapshots and scores, cancels their answer timers and sends `{"error":"missing"}` to connected clients before closing their sockets. A paired TV requests a new PIN. The board and uploads remain available.

A board with no playable cards returns HTTP 400 with `{"error":"empty"}`. Other invalid requests can return 400 with `invalid`. HTTP 401 with `login` can indicate failed authentication or a board the caller cannot host. Check access before retrying.

## Setup and device checks

Use a separate socket at `/game/socket` for each check. These messages do not create games or players.

1. Send `{"role":"setup","board":"<boardId>","token":"<userToken>"}` as an authorized host. The server replies with `report`, a temporary `key` and optional Wi-Fi `origin`. The [report](../../game/readiness.js) contains title, editable, backup, questions, answers, empty, missing, unavailable, external and issues. An issue contains a zero-based card index, kind, side, category and points. No question text, answers, notes, URLs or filenames are sent.
2. Missing counts distinct unmatched filenames. Unavailable counts uploaded assets that fail a HEAD check within the six-second overall budget. External counts sides referencing external URLs, which the server never fetches. The report is a snapshot. Reconnect for a fresh check. An empty playable set prevents hosting.
3. On a device, open `/check#<key>` on the provided origin or current site. Its socket sends `{"role":"probe","token":"<key>"}` and receives `{"ready":true}`. Send `{"type":"pulse"}` to receive `{"confirmed":true}`. Pulses less than 300 ms apart on one socket are ignored. The setup host receives `{devices,pulses}` when devices connect, send test buzzes or leave. Limit 100 devices. Closing setup invalidates the key and closes the probes.

## Local Wi-Fi sharing

In default loopback mode, authenticated setup and host sockets with a matching HTTP Origin on localhost or 127.0.0.1 receive an additional `wifi` object in reports and state messages. Its `state` is `unavailable` (helper offline), `off` (default after pairing), `busy` or `on`. The [Mac helper](../../wifi/helper.mjs) and [controller](../../game/wifi.js) authenticate each other with a per-install key. No credentials are needed on the phone.

On that same authorized socket, send `{"type":"wifi","enabled":true}` or `false`. This changes **all** rooms on the Mac. Guests, duplicate requests, non-boolean values and commands while busy or unavailable are ignored. Setup hosts, room hosts and displays receive separate `{"network":true}` updates with optional `origin` and (for local hosts) `wifi`. Preserve the existing report, check key and game state. Rebuild links using the new origin or the current site if omitted. Off states can include `wifi.reason` of `noWifi`, `portBusy`, `failed`, `expired` or `changed`. A helper timeout or disconnect returns to unavailable.

The guest site on port 8789 serves the check, join and TV screens, static assets and authorized game media. Its socket accepts only probe, player, tv and display roles. Creator HTTP routes return 404. See [Wi-Fi setup](../../README.md#play-over-wi-fi) for limits and shutdown conditions. Legacy and public modes omit the switch.

## Connect each role

Open a separate socket per participant at `/game/socket` using `ws` for HTTP or `wss` for HTTPS. If present, the Origin host and port must match the request host and port. Send one JSON object per message, up to 8,192 bytes. Send one of these as the first message and wait for state.

| Role | First message |
| --- | --- |
| Host | `{"role":"host","code":"123456","token":"<userToken>"}` |
| Waiting TV | `{"role":"tv"}` (wait for a PIN) |
| Reconnecting TV or separate tab | `{"role":"display","code":"123456","token":"<displaySecret>"}` |
| New player | `{"role":"player","code":"123456","name":"Alex","avatar":0}` |
| Returning player | `{"role":"player","code":"123456","token":"<playerKey>"}` |

The host receives `state.display`. It is the secret in the fragment of `/live/<code>#<displaySecret>`. Player invitations use `/play/<code>`. Use the broadcast `origin` for Wi-Fi links when supplied, otherwise the app origin.

New players need open invitations, a free slot, a unique trimmed name of 1–24 characters (case-insensitive comparison) and an integer avatar index from 0 to 7. A successful player connection first receives `{id, key}`. Keep the key private per game and player. Reconnect with the key even when invitations have closed.

## Pair a TV

The browser tries the WebSocket first. If it fails before the first message or stays silent for four seconds, `/tv` opens a read-only HTTP stream. Send `POST /game/tv` with `Content-Type: application/json` and the same initial `tv` or `display` object as above (maximum 512 bytes). The response is `text/event-stream` with one JSON object per `data:` event and keepalive comments every ten seconds. Closing the response releases the screen and its pending PIN. Reconnect with the display credential in the POST body, never in the URL. This endpoint accepts no commands or other roles. Both transports use the same pairing, display permissions and revocation rules.

1. Open `/tv` on the advertised origin. An unauthenticated `tv` connection receives `{"tvPin":"0428","expiresIn":120000}` with an illustrative four-digit string. Each code belongs to a single waiting connection and changes after two minutes. Closing the connection invalidates the code. The server allows 200 waiting screens and returns `full` at capacity.
2. An authenticated room host sends `{"type":"pairTV","pin":"0428"}` on the host socket. The host receives `tvResult` of `paired`, `invalid` (missing, expired or consumed) or `limited` (six attempts per account per minute). Pairing works in rehearsal and live rooms independently of player invitations.
3. Success consumes the PIN. The waiting screen receives `{"paired":{"code":"123456","token":"<displaySecret>"}}`, becomes a display and receives normal display state. Keep the credential private. The browser stores it in session storage for the current tab and reconnects as `display`. If storage is unavailable, the TV can still reconnect in memory until the page reloads. Pair again after a reload in that case. The four digits never grant access to a room by themselves.
4. The host can send `{"type":"disconnectTV"}`. The server rotates the room's display secret, invalidates previous display links and sends `{"tvDisconnected":true}` before closing display connections. The TV returns to pairing. Players and scores are unaffected.

## Read state before acting

Broadcasts contain `state` and may include `event` (the accepted command type) and `origin`. Treat each state as a replacement. A connection can trigger a broadcast with no event.

- All game roles see `paused`, `rehearsal`, optional `remainingMs` for the current response, `phase`, `players`, `invite`, `limit`, `index`, `winner`, `open`, `blocked` and `epoch`. During a card they also see `category` and `points`. A player entry contains `id`, `name`, `avatar` and `score`. The current responder's ID is `winner`.
- The host and TV also see optional `pick` (highlighted zero-based column), `columns`, `grid` entries with `value`, `available`, `used` and `missed`, and the current `face` when applicable. The boolean `missed` becomes true on a skip or when all remaining players have answered incorrectly and cannot retry. In the latter case it is already true during the answer, before `used` becomes true. Reopening clears both flags. Previously played cards in older saves default to `missed: false`. Playback uses `play.position` in seconds and `play.at` and `now` in server milliseconds.
- Only the host receives `screens` (connected displays), `board`, `seconds` (answer timer), `returnSeconds` (auto-return delay), optional `returnMs` (time left during the answer), player `online` flags, question-specific `notes`, `display`, the [private media preview secret](media.md#playback-access) `preview` on new sessions, `canUndo` and the private `answer` during a question. The TV receives the answer as `face` after reveal. Phones receive neither face.

## Send commands

Send commands only after the relevant state arrives. The examples below use illustrative indexes, IDs and epochs. Use the **latest** `state.epoch` for each buzz and scoring decision. A winning buzz itself changes the epoch.

| Sender | Message | Result |
| --- | --- | --- |
| Host | `{"type":"invite","open":true,"limit":12}` | Opens invitations. Use false to close. Always include a limit of 1–100 covering current players. The default is 32. Opening pauses media and suspends buzzing. |
| Host | `{"type":"start"}` | Moves from `lobby` to `board` and closes invitations. |
| Host | `{"type":"timer","seconds":15}` | Integer 0–120, default 0 disables. Set before a winner. Time starts on an accepted buzz. At zero, the host still decides. |
| Host | `{"type":"returnTimer","seconds":5}` | Room setting, integer 0–120 seconds. Default 5, use 0 for manual return. Updates during an answer restart or disable its countdown. |
| Host | `{"type":"pause","paused":true}` | During play with invitations closed, suspend buzzing, timing and playback. Use false to resume. The responder is preserved. Both transitions invalidate stale buzzes. |
| Host | `{"type":"category"}` | On the board, highlight a random category with remaining cards. Include `"clear":true` to remove it. |
| Host | `{"type":"random"}` | Opens an unused playable card, restricted to the highlighted column when set. Manual selection is unrestricted. |
| Host | `{"type":"simulate","id":"<playerId>","epoch":7}` | Rehearsal only. Attempt a buzz for one simulated player using normal buzzer rules. |
| Host | `{"type":"reset"}` | Rehearsal only. Restore three players, unused cards and initial controls, keeping the session code, TV link and board snapshot. |
| Host | `{"type":"select","index":2}` | Opens the zero-based row-major card in `question`. Selecting a used card reopens it and retains previous scores. Rehearsal also accepts selection from another open card. |
| Host | `{"type":"gate","open":true}` | Unlocks buzzers and releases any responder. False locks them. |
| Player | `{"type":"buzz","epoch":7}` | First eligible arrival wins while open. Late, blocked and stale attempts are silently ignored. Check `winner`. |
| Host | `{"type":"wrong","epoch":8}` | Applies penalty and retry rules. Reopens buzzing if anyone can try again. Otherwise it reveals the answer and starts auto-return. |
| Host | `{"type":"correct","epoch":8}` | Awards the responder the card value and switches to `answer`. |
| Host | `{"type":"reveal"}` | Reveals the answer without changing scores. |
| Host | `{"type":"skip"}` or `{"type":"continue"}` | Marks the card used and returns to `board` or ends live play on the last playable card. Leaving a question directly counts as a skip. Continuing after the answer preserves the outcome. Both clear `blocked`. |
| Host | `{"type":"media","position":12.5,"playing":true}` | Plays from an absolute position in seconds. Use false to pause at that position. Replay from the side's start time. |
| Host | `{"type":"adjust","id":"<playerId>","delta":-50}` | Adds a signed integer to the player's score, up to 100,000 in either direction. |
| Host | `{"type":"undo"}` | When `canUndo` is true, reverses the last score decision. Adjudication undo can also restore a question and responder. |
| Host | `{"type":"remove","id":"<playerId>"}` | Removes the player and score, clears undo and disconnects that player's sockets. Reveals the answer if only blocked players remain on the question. |
| Host | `{"type":"finish"}` | Ends play, closes invitations and sets `phase` to `finished`. Rank the players by score descending, with equal scores sharing a rank. |

Entering `answer` starts auto-return, including when all players are blocked. At expiry the server advances the card even if the host disconnected. Normally it broadcasts `event: "continue"` with the board state. Live deadlines survive a restart. Pauses and invitations freeze the countdown. To advance early, send `continue` with the current epoch. Stale epochs on this command are ignored.

When a skip, manual advance or timer expiry leaves no available unused cards in a live game, the server broadcasts `event: "finish"` with `phase: "finished"`. Empty slots are ignored. Both automatic and explicit finishes close invitations and remove the game from the resume list. Rehearsals return to the board even after the last card.

In `finished`, check the host's `canUndo`. Finishing from an answer keeps the last scoring snapshot only if it belongs to that card. A skip, a score adjustment without a question snapshot or a previous card's score cannot reopen the game. A host can send `{"type":"undo","epoch":9}` using the **current** epoch. Missing or stale epochs and unavailable undo return `invalid`. Success consumes the snapshot, restores the score, question, responder and blocked players, restarts any response timer and broadcasts `event: "undo"` to all screens. The live game reappears in `GET /game/rooms` until it ends again.

Player presence is determined from open sockets. Reconnection restores the same player with their key. Heartbeat detection can lag a disconnect. During an invitation, the timer is suspended and only invitation, lobby start, player management, timer and finish commands are accepted. When paused, resume before issuing live commands.

Rehearsals use the same host and TV handshakes and streaming permissions. They live in memory, never appear in the live history and expire on service restart or during cleanup when disconnected and inactive for over an hour.

The server can return `{"error":"<reason>"}` with `login`, `missing`, `closed`, `full`, `taken`, `removed` or `invalid`. Inspect the current state before repeating an action. After a disconnect, repeat the role handshake and wait for the persisted state. Finished games leave the resume list immediately and are eligible for cleanup on a room listing after 24 hours.

See [server rules and projections](../../game/rules.js), [the Angular client](../../web/src/app/room.ts) and [round click paths](../click-paths/round.md).
