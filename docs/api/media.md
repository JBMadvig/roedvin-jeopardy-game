# Upload, attach and stream media

An upload belongs to one board. A question and an answer can each have text plus one image, audio clip, video or YouTube embed. See the [complete upload example](README.md) for a working SDK call.

## Board files

1. [Create or read the board](boards.md) as its owner. To reuse an upload, list `GET /api/collections/assets/records` with the URL-encoded filter `board="<boardId>"`. The SDK equivalent is `pb.collection('assets').getFullList({ filter: pb.filter('board={:id}', { id: boardId }) })`.
2. To upload, send an authenticated `POST /api/collections/assets/records` with multipart form fields `board` (board ID) and `file` (one binary file). Let the HTTP client generate the multipart boundary. The maximum is 250 MiB per file.
3. Use the returned `id` and stored `file` name verbatim. Set the side's `asset` to `id + '/' + file`. Keep `url` empty. The stored filename may differ from the original.
4. Put the updated side in the appropriate card and [save the full content](boards.md#edit-without-losing-other-cards). Read it back and preview the side. If saving fails, the upload already exists. Reuse it on retry.

Example question after substituting the returned file identifiers and choosing a clip.

```json
{
  "text": "Hvilket instrument hører du?",
  "kind": "audio",
  "asset": "<assetId>/<storedFilename>",
  "url": "",
  "start": 12.5,
  "end": 20
}
```

| Kind | Accepted upload MIME types |
| --- | --- |
| `image` | `image/png`, `image/jpeg`, `image/gif`, `image/webp` |
| `audio` | `audio/mpeg`, `audio/wav`, `audio/x-wav`, `audio/mp4`, `audio/ogg` |
| `video` | `video/webm`, `video/mp4`, `video/quicktime` |

Playback also depends on the target browser's codecs. The editor infers the kind from the filename. For MP4 audio, use a matching audio extension such as `.m4a` because `.mp4` is treated as video.

Only the owner can upload. Other signed-in users can list and fetch all its assets, including unused uploads, only while both `shared` and `reusable` are true. Duplicating copies the referenced uploads under fresh asset IDs. Ordinary accounts have no asset update or delete rule. Removing a reference leaves the file in the board's library. Deleting the board cascades to its files.

## External sources and timing

- For direct media, set `kind` to `image`, `audio` or `video`, provide an HTTPS `url` with a dotted hostname and no credentials, IP literal or local suffix and set `asset` to `""`. Check that the host allows embedding and seeking.
- For YouTube, use `kind: "youtube"` with a supported watch, shortened, embed or Shorts URL and an empty `asset`. The [URL parser](../../web/src/app/board.ts) expects an 11-character video ID. Some videos block embeds.
- For time-based media, `start` and `end` are absolute seconds. Use a nonnegative start and either 0 for playback through the end or an end greater than the start. Reuse one upload for multiple clips. Clip boundaries control playback only. Anyone able to fetch the file can access the entire recording.
- For no media, clear `kind`, `asset` and `url` and set both times to 0.

## Playback access

[Setup](games.md#setup-and-device-checks) checks each distinct referenced upload with an internal HEAD request. This checks availability without downloading file contents. Test actual playback in rehearsal.

The inline preview under **Board media** and the full card preview use the same protected file endpoint. Audio and video request metadata and support seeking. The editor requests `POST /api/files/token` with the account authorization header. Use the returned file token for `GET /api/files/assets/<assetId>/<storedFilename>?token=<fileToken>`. Request a fresh token if needed. Store only the asset reference on the board.

On the TV or host, `GET` or `HEAD /game/media/<code>/<displaySecret>/<assetId>/<storedFilename>` serves only the uploaded asset on the current face. The game proxy forwards byte ranges. For a file of at least 64 bytes, `Range: bytes=0-63` should return HTTP 206 with 64 bytes. After the face changes, a request for the previous asset fails unless that same asset is current again. For a new session the host may also substitute the separate `state.preview` secret for the display secret to preview the current answer asset during the question. Disconnecting displays from the host rotates the display secret, invalidating earlier TV media URLs. Keep all playback URLs private.

The host's [media command](games.md) starts playback on both screens. A display can call `play()` before metadata arrives and synchronize the position on `loadedmetadata`. If the browser denies audible video playback, the display retries muted and offers a local unmute button. If that also fails, use the display's playback button. These local permissions do not change the room's playback clock.

Sources include the [upload rules](../../pb/pb_migrations/1798000000_quiz.js), [download hook](../../pb/pb_hooks/assets.pb.js), [player](../../web/src/app/media.ts) and [game proxy](../../game/server.js).
