# Rødvin Quiz API

Use the same origin as the app, normally `http://localhost:8787`. [Caddy](../../web/Caddyfile) routes `/api/` requests to PocketBase and `/game/` requests to the game service. Use HTTPS on public hosts. The [local Wi-Fi guest site](games.md#local-wi-fi-sharing) only supports devices and game clients. Use localhost for creator operations.

| Task | Reference | Verify in the app |
| --- | --- | --- |
| Create, edit or share a board | [Boards and card schema](boards.md) · [Example JSON](examples/board.json) | [Boards](../click-paths/boards.md) · [Editor](../click-paths/editor.md) |
| Generate, import, export, copy or rate | [Portable board format and template API](import-export.md) · [JSON](examples/import.json) · [CSV](examples/import.csv) | [Files and templates](../click-paths/transfer.md) |
| Upload files, attach clips or use URLs | [Media](media.md) | [Card preview](../click-paths/editor.md) |
| Pair, reconnect or disconnect a TV | [TV pairing](games.md#pair-a-tv) | [Host and TV](../click-paths/host.md#connect-the-tv) |
| Check readiness, test a connection or rehearse | [Setup and practice API](games.md#setup-and-device-checks) | [Game night setup](../click-paths/setup.md) |
| Create or resume a game, join, buzz and score | [Games and WebSockets](games.md) | [Host](../click-paths/host.md) · [Player](../click-paths/player.md) · [Round](../click-paths/round.md) |

## Authenticate as the intended creator

Send JSON with `Content-Type: application/json`. For authenticated HTTP calls use `Authorization: <token>` with the raw PocketBase user token. Never put the account token in a URL, example file, log or chat.

| Method and path | Request | Result |
| --- | --- | --- |
| `POST /api/collections/users/records` | `{"email":"<email>","password":"<password>","passwordConfirm":"<password>"}` | Creates a user. Only register when requested or in an isolated test. Sign in separately. |
| `POST /api/collections/users/auth-with-password` | `{"identity":"<email>","password":"<password>"}` | Returns `token` and `record`. The user ID is `record.id`. |
| `POST /api/collections/users/auth-refresh` | Authorization header, no body | Returns a refreshed token and user record. Check the ID before writing. |

If authentication is unavailable, use an authorized signed-in browser or have the user authenticate locally. Avoid copying credentials between environments. Use separate sessions for different accounts.

## Example — create a private board with an audio question

This example **creates one board and uploads one file**. It uses the existing PocketBase SDK, the [two-by-two board](examples/board.json) and the bundled correct-answer sound. No live game starts. Run from the repository root with Node 24 and the dependencies installed in `web`. Supply `QUIZ_URL`, `QUIZ_TOKEN` and the intended `QUIZ_USER_ID` through the local process environment. These names are inputs to this example only.

```sh
(
  cd web || exit 1
  node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import PocketBase from 'pocketbase';

const { QUIZ_URL, QUIZ_TOKEN, QUIZ_USER_ID } = process.env;
assert(QUIZ_URL && QUIZ_TOKEN && QUIZ_USER_ID, 'Missing quiz environment');
const pb = new PocketBase(QUIZ_URL);
pb.authStore.save(QUIZ_TOKEN);
const { record } = await pb.collection('users').authRefresh();
assert.equal(record.id, QUIZ_USER_ID);

const draft = JSON.parse(await readFile('../docs/api/examples/board.json', 'utf8'));
const sound = new File([await readFile('public/fx/correct.wav')], 'correct.wav', { type: 'audio/wav' });
const boards = pb.collection('boards');
const board = await boards.create({ ...draft, owner: record.id });
console.log('Created board', board.id);

const file = await pb.collection('assets').create({ board: board.id, file: sound });
const { content } = board;
content.cards[0].question = {
  text: 'Hvilken lyd hører du?', kind: 'audio', url: '',
  asset: file.id + '/' + file.file, start: 0, end: 0
};
content.cards[0].answer.text = 'En klokke';
await boards.update(board.id, { content });
const saved = await boards.getOne(board.id);
assert.equal(saved.owner, record.id);
assert.equal(saved.shared, false);
assert.deepEqual(saved.content, content);
console.log(new URL('/edit/' + saved.id, QUIZ_URL).href);
JS
)
```

Open the printed editor URL as the owner. Preview both sides of the first card and check the sound. If a later step fails, use the printed board ID to inspect the board and its assets before retrying. Repeating the entire example creates another board.

For a larger import, construct and check all cards locally first. Create the private board, reuse or upload the required files, then save the complete content once. Verify the saved record and media before sharing or presenting.
