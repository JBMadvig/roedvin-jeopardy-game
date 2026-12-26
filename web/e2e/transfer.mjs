import { chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { ZipWriter, Uint8ArrayWriter, TextReader } from '@zip.js/zip.js';
import PocketBase from 'pocketbase';

const base = process.env.QUIZ_URL || 'http://localhost:8787';
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
async function account() {
  const pb = new PocketBase(base);
  const email = crypto.randomUUID() + '@example.com',
    password = crypto.randomUUID();
  await pb.collection('users').create({ email, password, passwordConfirm: password });

  const context = await browser.newContext({ locale: 'en-GB' });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(base + '/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Password').fill(password);
  const login = page.waitForResponse('**/users/auth-with-password');
  await page.getByRole('button', { name: /Log in/ }).click();
  const { token, record } = await (await login).json();
  pb.authStore.save(token, record);
  await page.waitForURL('**/boards');
  return { pb, page };
}
const click = (p, name) => p.getByRole('button', { name }).click();
const shot = async (p, name) => {
  if (process.env.QUIZ_SHOTS)
    await p.screenshot({ path: process.env.QUIZ_SHOTS + '/' + name + '.png' });
};
const title = 'Riffs ' + crypto.randomUUID().slice(0, 6);
const media = { type: 'audio', file: 'correct.wav', start: 0.1, end: 0.6 };
const sample = {
  version: 1,
  title,
  categories: [
    {
      name: 'Guitar',
      questions: [
        {
          points: 250,
          question: '=1+1',
          answer: 'Two',
          notes: 'Host hint',
          media,
          answerMedia: media,
        },
      ],
    },
  ],
};
const file = (name, buffer) => ({
  name,
  mimeType: 'application/octet-stream',
  buffer: Buffer.from(buffer),
});
let page;
try {
  const owner = await account();
  page = owner.page;
  const boards = owner.pb.collection('boards');
  const dialog = page.locator('app-transfer dialog');
  const input = dialog.locator('input[type=file]');
  const paste = async (data) => {
    await dialog.getByLabel('Or paste JSON').fill(JSON.stringify(data));
    await click(dialog, /Preview import/);
  };
  await click(page, /Generate with AI/);
  await dialog.getByLabel('Topic').fill('Guitar riffs');
  await dialog.getByLabel('Language').selectOption('Danish');
  await dialog.getByLabel('Categories').selectOption('2');
  await expect(dialog.getByLabel('Prompt', { exact: true })).toHaveValue(
    /Danish about Guitar riffs.*official Danish names.*original name in parentheses.*2 categories/s,
  );
  await shot(page, 'prompt');
  await dialog.getByText(/Find answer images/).click();
  const followUp = dialog.getByLabel('Follow-up prompt');
  await expect(followUp).toHaveValue(/Google Images.*Danish name.*direct HTTPS.*answerMedia/s);
  await click(dialog, /Copy image prompt/);
  await expect(dialog.getByRole('button', { name: 'Copied!' })).toBeVisible();
  await dialog.getByLabel('Language').selectOption('English');
  await expect(followUp).toHaveValue(/English name/);
  await click(dialog, /Paste result/);
  const schemaDownload = page.waitForEvent('download');
  await click(dialog, /JSON Schema/);
  const schema = JSON.parse(await readFile(await (await schemaDownload).path(), 'utf8'));
  expect(schema.additionalProperties).toBe(false);
  await paste({ ...sample, owner: 'stranger' });
  await expect(dialog.getByRole('alert')).toBeVisible();
  await paste({
    ...sample,
    categories: [
      {
        name: 'Test',
        questions: [{ question: 'Q', media: { type: 'image', url: 'file:///example.png' } }],
      },
    ],
  });
  await expect(dialog.getByRole('alert')).toContainText('HTTPS');
  const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await writer.add('board.json', new TextReader(JSON.stringify(sample)));
  await writer.add('media/../file.wav', new TextReader('invalid'));
  await input.setInputFiles(file('bad.zip', await writer.close()));
  await expect(dialog.getByRole('alert')).toContainText(/ZIP|Unsafe filename/);
  await paste({
    ...sample,
    categories: [
      {
        name: 'Photos',
        questions: [
          {
            question: 'Q',
            answer: 'Sample name',
            answerMedia: { type: 'image', url: 'https://example.org/photo.jpg' },
          },
        ],
      },
    ],
  });
  await expect(dialog.getByText('https://example.org/photo.jpg')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Create private board/ })).toBeDisabled();
  await click(dialog, /Back/);
  await paste(sample);
  await expect(dialog.getByText(/Missing files/)).toBeVisible();
  await input.setInputFiles(file('correct.wav', 'plain text'));
  await expect(dialog.getByRole('alert')).toContainText('extension');
  await input.setInputFiles('public/fx/correct.wav');
  await expect(dialog.getByText(/1 \/ 1 files/)).toBeVisible();
  expect(
    await boards.getFullList({
      filter: owner.pb.filter('owner={:me}', { me: owner.pb.authStore.record.id }),
    }),
  ).toHaveLength(0);
  await shot(page, 'import');
  await click(dialog, /Create private board/);
  await page.waitForURL('**/edit/*');
  const id = page.url().split('/').pop();
  const original = await boards.getOne(id);
  const asset = original.content.cards[0].question.asset;
  expect(asset).toBeTruthy();
  expect(original.content.cards[0].answer.asset).toEqual(asset);
  expect(original.shared).toBe(false);
  await expect(
    boards.update(id, { content: { ...original.content, rows: [] } }),
  ).rejects.toMatchObject({ status: 400 });
  console.log(
    'Prompt, schema, malformed files, preview without writes, shared clip and API validation OK',
  );
  await click(page, /Settings/);
  await page.getByLabel('Public to other accounts').check();
  await click(page, /Done/);
  await click(page, /^Save$/);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  const other = await account();
  await other.page.getByRole('link', { name: 'Community' }).click();
  const listing = other.page.locator('article').filter({ hasText: title });
  await expect(listing.getByText('Play only')).toBeVisible();
  await expect(
    other.pb.collection('boards').getOne(id, { headers: { XQuizHost: '1' } }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    owner.pb
      .collection('ratings')
      .create({ voter: owner.pb.authStore.record.id, board: id, stars: 5 }),
  ).rejects.toMatchObject({ status: 400 });
  await click(listing, /Rate 5/);
  await expect(listing.getByText('★ 5.0 (1)')).toBeVisible();
  await click(listing, /Rate 4/);
  await expect(listing.getByText('★ 4.0 (1)')).toBeVisible();
  await click(listing, /Present/);
  await other.page.waitForURL('**/setup/*');
  await expect(other.page.getByText('Download ZIP backup')).toHaveCount(0);
  await click(other.page, /Present/);
  await click(other.page, /Start game/);
  await other.page.locator('.tile').first().click();
  await click(other.page, /Preview media/);
  await other.page.waitForFunction(() => document.querySelector('aside audio')?.duration > 0);
  const otherCode = other.page.url().split('/').pop();
  await other.page.goto(base + '/boards');
  await click(page, /Settings/);
  await page.getByLabel('Allow copies and exports').check();
  await click(page, /Done/);
  await click(page, /^Save$/);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await other.page.getByRole('link', { name: /Trending templates/ }).click();
  await expect(listing.getByText('Duplicate')).toBeVisible();
  await shot(other.page, 'templates');
  await click(listing, /Duplicate/);
  await other.page.waitForURL('**/edit/*');
  const copy = await other.pb.collection('boards').getOne(other.page.url().split('/').pop());
  expect(copy.shared).toBe(false);
  expect(copy.content.cards[0].notes).toEqual('Host hint');
  expect(copy.content.cards[0].question.asset).not.toEqual(asset);
  await expect(
    other.pb.collection('boards').update(copy.id, { content: original.content }),
  ).rejects.toMatchObject({ status: 400 });
  const plain = { text: '', kind: '', url: '', asset: '', start: 0, end: 0 };
  const large = await boards.create({
    owner: owner.pb.authStore.record.id,
    title: 'Around the world',
    shared: false,
    content: {
      ...original.content,
      columns: Array.from({ length: 7 }, (_, i) => 'Category ' + i),
      rows: [100, 200, 300, 400, 500, 600],
      cards: Array.from({ length: 42 }, (_, i) => ({
        points: 0,
        question: { ...plain, text: i === 7 ? 'Second row' : '' },
        answer: plain,
      })),
    },
  });
  const rooms = base + '/game/rooms';
  const headers = { Authorization: owner.pb.authStore.token };
  const createRoom = async () =>
    (await (await page.request.post(rooms + '/' + id, { headers })).json()).code;
  const first = await createRoom();
  await createRoom();
  await createRoom();
  for (const [board, codes] of [
    [id, [first, otherCode]],
    [large.id, [first]],
  ]) {
    const denied = await page.request.delete(rooms + '/' + board, { headers, data: { codes } });
    expect(denied.status()).toBe(400);
  }
  await page.goto(base + '/boards');
  const mine = page.locator('article').filter({ hasText: title });
  const wide = page.locator('article').filter({ hasText: large.title });
  await expect(wide.locator('.cover b')).toHaveCount(5);
  await expect(wide.locator('.cover i')).toHaveCount(25);
  await expect(wide.locator('.cover i').nth(5)).toHaveClass('filled');
  await expect(wide.locator('.columns')).toHaveText('+2 more');
  await expect(wide.locator('.rows')).toHaveText('+1 more');
  await expect(wide.locator('.meta')).toContainText('7 × 6');
  await expect(mine.locator('.extra')).toHaveCount(0);
  const summary = mine.locator('summary');
  await expect(summary).toHaveText('Resume (3)');
  await expect(mine.locator('.session').first()).toBeHidden();
  const modal = page.getByRole('dialog');
  await shot(page, 'board-cards');
  await summary.click();
  await expect(mine.getByRole('link', { name: /Resume/ })).toHaveCount(3);
  const active = await page.context().newPage();
  await active.goto(base + '/host/' + first);
  await click(active, /Start game/);
  await active.locator('.tile').first().click();
  await click(active, /Reveal answer/);
  await expect(active.getByRole('button', { name: /Continue/ })).toBeVisible();
  await click(mine, new RegExp('Delete session ' + first));
  await expect(modal).toContainText(first);
  await click(modal, /^Delete$/);
  await expect(active.getByRole('alert')).toContainText('Game not found');
  await active.close();
  await expect(summary).toHaveText('Resume (2)');
  await click(mine, /Delete all sessions/);
  await click(modal, /Cancel/);
  await expect(summary).toHaveText('Resume (2)');
  await click(mine, /Delete all sessions/);
  const later = await createRoom();
  await click(modal, /^Delete$/);
  await expect(summary).toHaveCount(0);
  await page.reload();
  await expect(summary).toHaveText('Resume (1)');
  await summary.click();
  await expect(mine.getByRole('link', { name: /Resume/ })).toContainText(later);
  const others = await other.page.request.get(rooms, {
    headers: { Authorization: other.pb.authStore.token },
  });
  expect((await others.json()).some((g) => g.code === otherCode)).toBe(true);
  console.log('Cropped preview, session counts, scoped delete, cancellation and ownership OK');
  await click(mine, /Export/);
  await page.route('**/boards/records/' + id + '*', (route) => route.fulfill({ status: 500 }), {
    times: 1,
  });
  await click(modal, /^JSON$/);
  await expect(modal.getByRole('alert')).toBeVisible();
  await click(modal, /Cancel/);
  const save = async (name) => {
    await click(mine, /Export/);
    const event = page.waitForEvent('download');
    await click(modal, new RegExp(name));
    await expect(modal).toHaveCount(0);
    return readFile(await (await event).path());
  };
  expect((await save('CSV')).toString()).toContain("'=1+1");
  const json = JSON.parse(await save('JSON'));
  expect(json.owner).toBeUndefined();
  expect(json.categories[0].questions[0].media.file).toEqual(asset.split('/')[1]);
  const zip = await save('ZIP');
  await boards.delete(id);
  await other.page.locator('.tile').first().click();
  await click(other.page, /^Preview$/);
  await other.page.waitForFunction(() => document.querySelector('audio')?.duration > 0);
  await click(page, /Import/);
  await input.setInputFiles(file('archive.zip', zip));
  await expect(dialog.getByText(/1 \/ 1 files/)).toBeVisible();
  await click(dialog, /Create private board/);
  await page.waitForURL('**/edit/*');
  const restored = await boards.getOne(page.url().split('/').pop());
  expect(restored.content.cards[0].question.start).toBe(0.1);
  expect(restored.content.cards[0].question.asset).toBeTruthy();
  console.log('Sharing, ratings, independent copy, CSV escaping and ZIP restore OK');
  await click(page, /Import categories/);
  await input.setInputFiles(
    file('Extra.csv', 'Category;Points;Question;Answer\r\nØl;500;"With; separator";Svar'),
  );
  await click(dialog, /Append categories/);
  await expect(page.locator('.tile')).toHaveCount(2);
  await expect(page.locator('.tile').last()).toContainText('With; separator');
  await page.locator('.tile').last().click();
  await click(page, /AI question/);
  await click(dialog, /Paste result/);
  await paste(sample);
  await click(dialog, /Use question/);
  await click(page, /Apply card/);
  await click(page, /^Save$/);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('.tile').last()).toContainText('Missing media');
  await click(page, /Present/);
  await page.waitForURL('**/setup/*');
  await expect(page.getByRole('button', { name: /Present anyway/ })).toBeEnabled();
  await expect(page.getByText(/1 missing file/)).toBeVisible();
  await shot(page, 'readiness');
  await page
    .getByRole('link', { name: /Review/ })
    .last()
    .click();
  await expect(page.locator('dialog[open]')).toContainText('Missing media');
  await expect(page.getByLabel('Text', { exact: true })).toHaveValue('Two');
  await expect(page.getByLabel('Host notes')).toHaveValue('Host hint');
  await page.goto(base + '/boards');
  await click(page, /Import/);
  await input.setInputFiles('../docs/api/examples/import.csv');
  await expect(dialog.getByText('Sound', { exact: true })).toBeVisible();
  await click(dialog, /Back/);
  await input.setInputFiles('../docs/api/examples/import.json');
  await dialog.getByLabel('Destination').selectOption(restored.id);
  await click(dialog, /Append categories/);
  await page.waitForURL('**/edit/' + restored.id);
  await expect(page.locator('.tile')).toHaveCount(8);
  await expect(page.locator('.tile').last()).toContainText('250');
  await expect(page.locator('.tile').first()).toContainText('=1+1');
  expect(errors).toEqual([]);
  console.log('CSV append, AI question and unresolved media saved OK');
} catch (error) {
  if (page) console.log(await page.getByRole('alert').allTextContents(), errors);
  throw error;
} finally {
  await browser.close();
}
