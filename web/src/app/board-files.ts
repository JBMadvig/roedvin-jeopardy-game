import { Board, Content } from './board';
import { pb, t, user } from './common';
import {
  Draft,
  MB,
  check,
  checkSize,
  csv,
  faces,
  fileKind,
  manifest,
  maxManifest,
  parseBoard,
  requiredFiles,
} from './portable';

export const maxBundle = 512 * MB;
const maxFile = 250 * MB;
const limit = () =>
  t('Limit: 250 MiB per file, 512 MiB total', 'Grænse: 250 MiB pr. fil, 512 MiB i alt');
const invalid = () => t('Invalid board ZIP', 'Ugyldig ZIP-fil');
export type Files = Map<string, File>;

export function download(name: string, data: Blob | string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    typeof data === 'string' ? new Blob([data], { type: 'text/plain;charset=utf-8' }) : data,
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Check the file signature as well as the extension. PocketBase applies its own MIME allowlist.
export async function inspectFile(file: File) {
  const name = file.name.normalize();
  fileKind(name);
  check(file.size > 0 && file.size <= maxFile, limit());
  const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const head = String.fromCharCode(...bytes);
  const ext = name.split('.').pop()!.toLowerCase();
  const formats: Record<string, boolean> = {
    png: head.startsWith('\x89PNG\r\n\x1a\n'),
    jpg: head.startsWith('\xff\xd8\xff'),
    gif: /^GIF8[79]a/.test(head),
    webp: /^RIFF....WEBP/s.test(head),
    wav: /^RIFF....WAVE/s.test(head),
    mp3: head.startsWith('ID3') || (bytes[0] === 255 && (bytes[1] & 224) === 224),
    mp4: head.slice(4, 8) === 'ftyp',
    webm: head.startsWith('\x1a\x45\xdf\xa3'),
    ogg: head.startsWith('OggS'),
  };
  check(
    formats[
      ({ jpeg: 'jpg', m4a: 'mp4', mov: 'mp4', oga: 'ogg' } as Record<string, string>)[ext] || ext
    ],
    name +
      ' · ' +
      t('File content does not match extension', 'Filens indhold passer ikke til filtypen'),
  );
}

export async function attach(files: Files, selected: File[]) {
  const result = new Map(files);
  for (const file of selected) {
    await inspectFile(file);
    const name = file.name.normalize();
    check(!result.has(name), t('Duplicate filename', 'Dublet af filnavn') + ' · ' + name);
    result.set(name, file);
  }
  check(
    result.size <= 288 && [...result.values()].reduce((sum, f) => sum + f.size, 0) <= maxBundle,
    limit(),
  );
  return result;
}

export async function unpack(file: File) {
  check(file.size <= maxBundle, limit());
  const { ZipReader, BlobReader } = await import('@zip.js/zip.js/index-native.js');
  const reader = new ZipReader(new BlobReader(file), {
    useWebWorkers: false,
    checkCrc32: true,
    checkOverlappingEntry: true,
    strictness: 'strict',
  });
  const media: File[] = [];
  const names = new Set<string>();
  let total = 0,
    raw = '';
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      const path = entry.filename.normalize();
      check(!entry.encrypted && !entry.symlink && !names.has(path) && names.size < 290, invalid());
      names.add(path);
      if (entry.directory && path === 'media/') continue;
      check(!entry.directory && (path === 'board.json' || /^media\/[^/]+$/.test(path)), invalid());
      const name = path.slice(6);
      if (path !== 'board.json') fileKind(name);
      const max = path === 'board.json' ? maxManifest : maxFile;
      check(entry.uncompressedSize <= max && total + entry.uncompressedSize <= maxBundle, limit());
      let size = 0;
      const parts: BlobPart[] = [];
      await entry.getData(
        new WritableStream<Uint8Array<ArrayBuffer>>({
          write(chunk) {
            size += chunk.byteLength;
            total += chunk.byteLength;
            check(size <= entry.uncompressedSize && total <= maxBundle, limit());
            parts.push(chunk);
          },
        }),
      );
      check(size === entry.uncompressedSize, invalid());
      if (path === 'board.json') raw = await new Blob(parts).text();
      else media.push(new File(parts, name));
    }
    check(raw, invalid() + ' · board.json');
    return { raw, media };
  } finally {
    await reader.close();
  }
}

async function retrieve(ref: string) {
  const [id, name] = ref.split('/');
  check(/^[a-z0-9]{15}\/[\w.-]+$/.test(ref), t('Invalid asset ID', 'Ugyldigt medie-id'));
  fileKind(name);
  const token = await pb.files.getToken();
  const res = await fetch(
    '/api/files/assets/' + id + '/' + name + '?token=' + encodeURIComponent(token),
    { redirect: 'error' },
  );
  check(res.ok, name + ' · ' + t('Media unavailable', 'Mediet er ikke tilgængeligt'));
  return new File([await res.blob()], name, { type: res.headers.get('content-type') || '' });
}

function refs(board: Draft) {
  const unique = new Set(
    faces(board.content)
      .map((s) => s.asset)
      .filter(Boolean),
  );
  check(
    new Set([...unique].map((s) => s.split('/')[1])).size === unique.size,
    t('Conflicting filenames', 'Modstridende filnavne'),
  );
  return unique;
}

export async function exportBoard(id: string, format: 'json' | 'csv' | 'zip') {
  const board = await pb.collection('boards').getOne<Board>(id);
  const data = manifest(board);
  const text = JSON.stringify(data, null, 2);
  parseBoard(text);
  const name = board.title.replace(/[^\p{L}\p{N} _-]/gu, '_').trim() || 'quiz';
  if (format === 'csv') return download(name + '.csv', '\uFEFF' + csv(data));
  if (format === 'json') return download(name + '.json', text);
  const { ZipWriter, BlobWriter, BlobReader, TextReader } =
    await import('@zip.js/zip.js/index-native.js');
  const writer = new ZipWriter(new BlobWriter('application/zip'), {
    level: 0,
    useWebWorkers: false,
  });
  await writer.add('board.json', new TextReader(text));
  let total = new Blob([text]).size;
  for (const ref of refs(board)) {
    const file = await retrieve(ref);
    total += file.size;
    check(total <= maxBundle, limit());
    await writer.add('media/' + file.name, new BlobReader(file));
  }
  const archive = await writer.close();
  check(archive.size <= maxBundle, limit());
  download(name + '.zip', archive);
}

export async function resolveFiles(id: string, content: Content, files: Files) {
  const result = structuredClone(content);
  for (const name of requiredFiles(result)) {
    const file = files.get(name);
    if (!file) continue;
    const asset = await pb.collection('assets').create({ board: id, file });
    for (const s of faces(result))
      if (s.missing === name) {
        s.asset = asset.id + '/' + asset['file'];
        s.kind = fileKind(name);
        delete s.missing;
      }
  }
  checkSize(result);
  return result;
}

export async function createPrivate(draft: Draft, files: Files) {
  const boards = pb.collection('boards');
  const created = await boards.create<Board>({
    title: draft.title,
    content: draft.content,
    shared: false,
    reusable: false,
    owner: user(),
  });
  try {
    if (files.size) {
      const content = await resolveFiles(created.id, draft.content, files);
      await boards.update(created.id, { content });
    }
  } catch (e) {
    // Roll back only the private board created by this import.
    await boards.delete(created.id);
    throw e;
  }
  return created.id;
}

export async function duplicate(id: string) {
  const original = await pb.collection('boards').getOne<Board>(id);
  const draft = parseBoard(JSON.stringify(manifest(original)));
  draft.title = (t('Copy of ', 'Kopi af ') + original.title).slice(0, 100);
  let files: Files = new Map();
  for (const ref of refs(original)) files = await attach(files, [await retrieve(ref)]);
  return createPrivate(draft, files);
}
