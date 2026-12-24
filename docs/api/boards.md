# Boards and cards

[Authenticate](README.md) as the creator. The collection path is `/api/collections/boards/records`. Send JSON objects. The [example board](examples/board.json) contains the editable fields. Add the signed-in user's ID as `owner` only when creating.

| Method and path | Behavior |
| --- | --- |
| `GET /api/collections/boards/records?sort=-updated` | Returns a page of visible records in `items`. Follow `page` through `totalPages` or use the SDK's `getFullList`. Returns owned boards and other users’ reusable shared boards. Use [templates](import-export.md#community-api) to discover play-only boards. |
| `GET /api/collections/boards/records/<id>` | Reads the complete record, including answers. Match by ID because titles can repeat. |
| `POST /api/collections/boards/records` | Creates a board from `{owner, title, shared, reusable, content}`. Both sharing flags default to false. Keep the returned `id`. |
| `PATCH /api/collections/boards/records/<id>` | Owner only. Send changed top-level fields. Including `owner`, even unchanged, violates the update rule. Returns the updated record. |
| `DELETE /api/collections/boards/records/<id>` | Owner only. Success has no body. Deletion also removes every board upload, including media referenced by live games. |

`title` must be nonblank and at most 100 characters. Keep `shared` false for private drafts. Setting it true lets other authenticated users host independent sessions and rate the board. Hosts see individual answers while playing. Set `reusable: true` only with explicit permission for full reads, all uploads, duplication and export. Other accounts cannot edit the original. Making a board private clears `reusable` and leaves existing copies intact. Anonymous players use the [game service](games.md). PocketBase maintains `updated`.

## Content schema

PocketBase requires a JSON object up to 1 MiB. The [validation hook](../../pb/pb_hooks/boards.pb.js) checks the structure, field names, scoring, rules, timing, media URLs and board ownership of each file. Use the [portable JSON](import-export.md) for user-facing imports. A successful record write alone does not establish that a board is playable.

| Field under `content` | App expectations |
| --- | --- |
| `columns` | Array of 1–12 category strings, left to right. |
| `rows` | Array of 1–12 integer point values, top to bottom. Each value is 1–100,000. The editor starts with `[100,200,300,400,500]`. |
| `cards` | Flat row-major array with exactly `columns.length * rows.length` entries, including empty slots. |
| `font`, `size` | Board-wide typeface `sans`, `bold` or `serif` and size in pixels (editor range 24–90). Defaults are `sans` and 48. |
| `rules.manual` | True starts questions with buzzers locked. |
| `rules.penalty` | True subtracts the card value on a wrong answer. |
| `rules.retry` | True lets a player who answered incorrectly buzz again on that card. All three rules default to false in a new editor board. Include the full `rules` object. |

Every card has `points`, `question` and `answer`. Optional `notes` is plain text up to 65,536 characters. It is included in readable board records, copies and exports. During a live question only the host receives notes. Use `points: 0` to inherit the row value, or an integer from 1 to 100,000 to override it. Each side has the same six required fields. An unresolved upload can also have `missing` set to the expected filename. Leave `kind`, `url` and `asset` empty in this case, retain its timings and remove `missing` when attaching the file. Use this object for a blank side.

```json
{ "text": "", "kind": "", "url": "", "asset": "", "start": 0, "end": 0 }
```

Set `text` for a text-only side. Either side can independently include [one media item](media.md). A card is available when its question has non-whitespace text or a nonempty media kind. A board can be saved empty, but hosting requires a playable card.

For zero-based coordinates, `index = row * columns.length + column`. The [sample](examples/board.json) yields values `[100,100,250,200]`. The override at index 2 is the first category of the second row. Moving a column also moves its card in every row.

## Edit without losing other cards

1. Read the current board. Check its ID, owner, title and target coordinates. Preserve existing fields outside the request.
2. Change the intended cards in memory. A patch containing `content` replaces that **whole JSON field**. Send the complete revised content in one PATCH. For play-only sharing send `{"shared":true,"reusable":false}`. For reusable templates send `{"shared":true,"reusable":true}`. For private drafts send `{"shared":false}`.
3. If editing takes time, re-read `updated` before writing. Reconcile any intervening edits. This check is advisory and does not provide an atomic lock.
4. Read back the record. Check dimensions, card order, inherited values, overrides, both sides and visibility. Preview media in the [editor](../click-paths/editor.md). Already-running games keep their original content.

On a rejected request, inspect the HTTP status and PocketBase field errors in `data`. An inaccessible board can appear missing. Check the user and ID before creating a replacement. For an uncertain create result, list the owner's recent boards before retrying.

Sources include the [collection rules](../../pb/pb_migrations/1798000000_quiz.js), [board model](../../web/src/app/board.ts), [editor](../../web/src/app/editor.ts) and [game validation](../../game/rules.js).
