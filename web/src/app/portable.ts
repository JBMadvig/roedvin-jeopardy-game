import { z } from 'zod';
import Papa from 'papaparse';
import { card, Card, Content, Side, side, mediaLink } from './board';
import { t } from './common';

export const MB = 1024 * 1024;
export const maxManifest = 2 * MB;
export function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
z.config({ jitless: true });
const text = z
  .string()
  .max(65536)
  .regex(/^[^\x00-\x08\x0b\x0c\x0e-\x1f]*$/);
const score = z.int().min(1).max(100000);
const times = {
  start: z.number().nonnegative().optional(),
  end: z.number().nonnegative().optional(),
};
const media = z.union([
  z.strictObject({
    type: z.enum(['image', 'audio', 'video']),
    file: z.string().min(1).max(255),
    ...times,
  }),
  z.strictObject({
    type: z.enum(['image', 'audio', 'video', 'youtube']),
    url: z.string().min(1).max(4096),
    ...times,
  }),
]);
const question = z.strictObject({
  question: text,
  answer: text.optional(),
  notes: text.optional(),
  points: score.optional(),
  media: media.optional(),
  answerMedia: media.optional(),
});
const schema = z.strictObject({
  version: z.literal(1),
  title: z.string().trim().min(1).max(100),
  categories: z
    .array(z.strictObject({ name: text, questions: z.array(question).max(12) }))
    .min(1)
    .max(12),
  rows: z.array(score).min(1).max(12).optional(),
  rules: z
    .strictObject({
      manual: z.boolean().optional(),
      retry: z.boolean().optional(),
      penalty: z.boolean().optional(),
    })
    .optional(),
  font: z.enum(['sans', 'bold', 'serif']).optional(),
  size: z.int().min(24).max(90).optional(),
});
export type Manifest = z.infer<typeof schema>;
type Media = z.infer<typeof media>;
export const jsonSchema = () => z.toJSONSchema(schema);
export const example: Manifest = {
  version: 1,
  title: 'Quiz',
  categories: [
    {
      name: 'Music',
      questions: [
        { question: 'How many strings does a standard guitar have?', answer: 'Six', points: 100 },
      ],
    },
  ],
};

export function fileKind(name: string) {
  check(
    name.length <= 255 &&
      !/[\\/:*?"<>|\x00-\x1f\x7f]/.test(name) &&
      !name.startsWith('.') &&
      name.trim() === name,
    t('Invalid media filename', 'Ugyldigt mediefilnavn'),
  );
  if (/\.(png|jpe?g|gif|webp)$/i.test(name)) return 'image';
  if (/\.(mp4|webm|mov)$/i.test(name)) return 'video';
  if (/\.(wav|mp3|m4a|ogg|oga)$/i.test(name)) return 'audio';
  throw new Error(t('Unsupported file', 'Filtypen understøttes ikke') + ' · ' + name);
}

function parseSide(label: string, value = '', source?: Media): Side {
  const result = { ...side(), text: value };
  if (!source) return result;
  const { type, start = 0, end = 0 } = source;
  check(
    (!end || end > start) && (type !== 'image' || (!start && !end)),
    label + ' · ' + t('Invalid clip times', 'Ugyldige kliptider'),
  );
  if ('file' in source) {
    const file = source.file;
    check(type === fileKind(file), label + ' · ' + t('Wrong file type', 'Forkert filtype'));
    // Keep an unresolved reference separate from live asset IDs. No broken media requests.
    return { ...result, missing: file.normalize(), start, end };
  }
  const link = mediaLink(type, source.url);
  check(link, label + ' · ' + t('Use a valid HTTPS media link', 'Brug et gyldigt HTTPS-medielink'));
  return { ...result, kind: type, url: link, start, end };
}

export interface Draft {
  title: string;
  content: Content;
}
export function parseBoard(raw: string, csvTitle?: string): Draft {
  check(
    new Blob([raw]).size <= maxManifest,
    t('Board file exceeds 2 MiB', 'Spilfilen er større end 2 MiB'),
  );
  let data: unknown;
  if (csvTitle !== undefined) data = parseCSV(raw, csvTitle);
  else {
    const input = raw.trim();
    const fenced = input.startsWith('```') && input.endsWith('```');
    try {
      data = JSON.parse(fenced ? input.slice(3, -3).replace(/^json/i, '') : input);
    } catch {
      throw new Error(
        t('Invalid JSON. Paste the complete object.', 'Ugyldig JSON. Indsæt hele objektet.'),
      );
    }
  }
  // Bound collection sizes before allocating validation issues for malformed rows.
  if (data && typeof data === 'object' && 'categories' in data && Array.isArray(data.categories)) {
    check(
      data.categories.length <= 12 &&
        data.categories.every((c) => !Array.isArray(c?.questions) || c.questions.length <= 12),
      t('Maximum grid size is 12 × 12', 'Maks. størrelse er 12 × 12'),
    );
  }
  if (data && typeof data === 'object' && 'rows' in data && Array.isArray(data.rows)) {
    check(data.rows.length <= 12, t('Maximum 12 rows', 'Maks. 12 rækker'));
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error((issue.path.join('.') || 'board') + ' · ' + issue.message);
  }
  const { title, categories, rows, rules, font = 'sans', size = 48 } = parsed.data;
  const height = Math.max(1, ...categories.map((c) => c.questions.length));
  check(
    !rows || rows.length >= height,
    t('More questions than rows', 'Flere spørgsmål end rækker'),
  );
  const defaults = rows ?? Array.from({ length: height }, (_, i) => (i + 1) * 100);
  const cards = defaults.flatMap((_, i) =>
    categories.map((c, j) => {
      const q = c.questions[i];
      if (!q) return card();
      const label = 'categories.' + j + '.questions.' + i;
      return {
        points: q.points ?? 0,
        ...(q.notes ? { notes: q.notes } : {}),
        question: parseSide(label + '.media', q.question, q.media),
        answer: parseSide(label + '.answerMedia', q.answer, q.answerMedia),
      };
    }),
  );
  const content = {
    columns: categories.map((c) => c.name),
    rows: defaults,
    cards,
    font,
    size,
    rules: { manual: false, retry: false, penalty: false, ...rules },
  };
  checkSize(content);
  return { title, content };
}

export function checkSize(content: Content) {
  check(
    new Blob([JSON.stringify(content)]).size <= MB,
    t('Board content exceeds 1 MiB', 'Spillets indhold overstiger 1 MiB'),
  );
}
export function faces(content: Content) {
  return content.cards.flatMap((c) => [c.question, c.answer]);
}
export function requiredFiles(content: Content) {
  return [
    ...new Set(
      faces(content)
        .map((s) => s.missing)
        .filter((n): n is string => !!n),
    ),
  ];
}

export function append(base: Content, extra: Content): Content {
  const columns = [...base.columns, ...extra.columns];
  check(columns.length <= 12, t('Maximum 12 columns.', 'Maks. 12 kolonner.'));
  const rows = [...base.rows, ...extra.rows.slice(base.rows.length)];
  const cards: Card[] = [];
  rows.forEach((value, i) => {
    for (const c of [base, extra]) {
      c.columns.forEach((_, j) => {
        const cell = c.cards[i * c.columns.length + j] ?? card();
        // Preserve the imported value when its original row default differs.
        cards.push(
          !cell.points && c.rows[i] && c.rows[i] !== value ? { ...cell, points: c.rows[i] } : cell,
        );
      });
    }
  });
  const result = { ...base, columns, rows, cards };
  checkSize(result);
  return result;
}

function exportSide(s: Side): Media | undefined {
  const file = s.missing || s.asset.split('/')[1];
  if (!s.kind && !file) return;
  const type = (file ? fileKind(file) : s.kind) as Media['type'];
  const timing = { ...(s.start ? { start: s.start } : {}), ...(s.end ? { end: s.end } : {}) };
  return file ? { type: fileKind(file), file, ...timing } : { type, url: s.url, ...timing };
}

export function manifest({ title, content }: Draft): Manifest {
  const { columns, cards, rows, rules, font, size } = content;
  return {
    version: 1,
    title,
    rows,
    rules,
    font: font as Manifest['font'],
    size,
    categories: columns.map((name, j) => ({
      name,
      questions: rows.map((_, i) => {
        const c = cards[i * columns.length + j];
        return {
          question: c.question.text,
          answer: c.answer.text,
          ...(c.notes ? { notes: c.notes } : {}),
          ...(c.points ? { points: c.points } : {}),
          media: exportSide(c.question),
          answerMedia: exportSide(c.answer),
        };
      }),
    })),
  };
}

const headers = [
  'Category',
  'Points',
  'Question',
  'Answer',
  'MediaType',
  'Media',
  'Start',
  'End',
  'AnswerMediaType',
  'AnswerMedia',
  'AnswerStart',
  'AnswerEnd',
  'Column',
  'Notes',
];
function csvMedia(row: Record<string, string>, prefix: string) {
  const source = row[prefix + 'Media']?.trim(),
    type = row[prefix + 'MediaType']?.trim().toLowerCase();
  if (!source && !type && !row[prefix + 'Start'] && !row[prefix + 'End']) return;
  return {
    type,
    ...(/^https:/i.test(source) ? { url: source } : { file: source }),
    start: Number(row[prefix + 'Start'] || 0),
    end: Number(row[prefix + 'End'] || 0),
  };
}

function parseCSV(raw: string, title: string) {
  const delimiter = raw.split(/\r?\n/, 1)[0].includes(';') ? ';' : ',';
  const parsed = Papa.parse<string[]>(raw, { delimiter, skipEmptyLines: 'greedy', preview: 146 });
  const first = parsed.data.shift() ?? [];
  check(first.length <= headers.length, t('Too many CSV columns', 'For mange CSV-kolonner'));
  const names = first.map((h) => headers.find((k) => k.toLowerCase() === h.trim().toLowerCase()));
  check(
    !parsed.errors.length &&
      parsed.data.length <= 144 &&
      names.every(Boolean) &&
      new Set(names).size === names.length &&
      headers.slice(0, 4).every((n) => names.includes(n)),
    t('Expected up to 144 rows with headers', 'Forventede maks. 144 rækker med overskrifter') +
      ' · Category,Points,Question,Answer',
  );
  const groups = new Map<string, { name: string; questions: unknown[] }>();
  parsed.data.forEach((values, i) => {
    check(values.length === names.length, 'CSV · ' + t('Check row ', 'Tjek række ') + (i + 2));
    const r = Object.fromEntries(names.map((k, j) => [k!, values[j]]));
    const key = r['Column'] || r['Category'];
    const c = groups.get(key) ?? { name: r['Category'], questions: [] };
    check(c.name === r['Category'], 'CSV · Column ' + key);
    c.questions.push({
      question: r['Question'],
      answer: r['Answer'],
      notes: r['Notes'],
      points: Number(r['Points']),
      media: csvMedia(r, ''),
      answerMedia: csvMedia(r, 'Answer'),
    });
    groups.set(key, c);
  });
  return { version: 1, title, categories: [...groups.values()] };
}

export function csv(board: Manifest) {
  const parts = (m?: Media) => [
    m?.type ?? '',
    m ? ('file' in m ? m.file : m.url) : '',
    m?.start ?? '',
    m?.end ?? '',
  ];
  const rows = board.categories.flatMap((c, j) =>
    c.questions.map((q, i) => [
      c.name,
      q.points ?? board.rows?.[i] ?? (i + 1) * 100,
      q.question,
      q.answer ?? '',
      ...parts(q.media),
      ...parts(q.answerMedia),
      j + 1,
      q.notes ?? '',
    ]),
  );
  return Papa.unparse([headers, ...rows], {
    quotes: true,
    escapeFormulae: /^\s*[=+@\-＝＋＠－\t\r]/,
  });
}
