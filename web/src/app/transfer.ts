import { Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { Board, Card, Content } from './board';
import { attach, createPrivate, download, Files, resolveFiles, unpack } from './board-files';
import { da, pb, t, user } from './common';
import {
  append,
  check,
  csv,
  Draft,
  example,
  faces,
  jsonSchema,
  maxManifest,
  parseBoard,
  requiredFiles,
} from './portable';

type Scope = 'new' | 'append' | 'category' | 'card';
const initial = () => ({
  topic: '',
  language: da() ? 'Danish' : 'English',
  difficulty: 'Mixed',
  columns: '5',
  rows: '5',
  notes: '',
  paste: '',
  target: '',
  consent: false,
});

@Component({
  imports: [FormField],
  selector: 'app-transfer',
  styleUrl: './transfer.css',
  templateUrl: './transfer.html',
})
export class Transfer {
  t = t;
  dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  boards = input<Board[]>([]);
  boardId = input('');
  content = input<Content>();
  applied = output<Content>();
  selected = output<Card>();
  scope = signal<Scope>('new');
  step = signal<'ai' | 'file' | 'preview' | 'closed'>('closed');
  model = signal(initial());
  f = form(this.model);
  busy = signal(false);
  error = signal('');
  copied = signal('');
  incomplete = computed(
    () =>
      this.draft()?.content.cards.filter(
        (card) => !card.answer.text.trim() && !card.answer.missing && !card.answer.kind,
      ).length ?? 0,
  );
  files = signal<Files>(new Map());
  draft = signal<Draft | null>(null);
  csvTitle = signal<string | undefined>(undefined);
  required = computed(() => (this.draft() ? requiredFiles(this.draft()!.content) : []));
  missing = computed(() => this.required().filter((name) => !this.files().has(name)));
  links = computed(() => [
    ...new Set(
      this.draft()
        ? faces(this.draft()!.content)
            .filter((s) => s.url)
            .map((s) => s.url)
        : [],
    ),
  ]);
  target = computed(() => this.boards().find((b) => b.id === this.model().target));
  prompt = computed(() => {
    const m = this.model();
    return [
      'Create a quiz board in ' +
        m.language +
        ' about ' +
        m.topic.trim() +
        '. Difficulty: ' +
        m.difficulty +
        '.',
      'Use the official ' +
        m.language +
        ' names for characters, places, objects and titles in the relevant local release or dub. Verify names against reliable sources. In answers, put the original name in parentheses after the localized name when they differ. If no localized name can be verified, keep the original. Never invent translations or give away the answer in the question.',
      'Return only valid JSON, version 1. Use exactly ' +
        m.columns +
        ' categories with ' +
        m.rows +
        ' questions each, ordered easiest to hardest. Use a short title, concise questions and accurate answers. No duplicate clues.',
      'Follow this structure: ' + JSON.stringify(example),
      'Use 100, 200, 300 etc. for points. Each question may also have media and answerMedia, one per side, only for provided files or HTTPS links. Example: "media":{"type":"audio","file":"riff-01.mp3","start":10,"end":18}. Types: image, audio, video, youtube. Use url instead of file for links. Clip times are optional seconds for audio/video. Never invent links or filenames.',
      m.notes.trim(),
    ]
      .filter(Boolean)
      .join('\n');
  });
  imagePrompt = computed(() =>
    [
      'Use the version 1 quiz JSON from your previous reply. Find a matching image for each answer that benefits from one, especially named characters. Search Google Images using the category, the ' +
        this.model().language +
        ' name and the original name.',
      'Verify the subject on the source site and check that the direct HTTPS URL loads an embeddable image without login. Only use images permitted for reuse. Never use a search result page, thumbnail proxy, temporary URL or invented link. If you cannot browse or verify a match, leave that answer unchanged.',
      'Add only "answerMedia":{"type":"image","url":"DIRECT_HTTPS_IMAGE_URL"} to questions without answerMedia. Preserve all existing fields, wording, order, points and media. Return the complete updated JSON only.',
    ].join('\n'),
  );
  open(step: 'ai' | 'file', scope: Scope = 'new', topic = '') {
    this.scope.set(scope);
    this.model.set({
      ...initial(),
      topic,
      columns: scope === 'new' ? '5' : '1',
      rows: String(scope === 'card' ? 1 : (this.content()?.rows.length ?? 5)),
    });
    this.copied.set('');
    this.go(step);
    this.dialog().nativeElement.showModal();
  }
  go(step: 'ai' | 'file' | 'closed') {
    this.step.set(step);
    this.files.set(new Map());
    this.draft.set(null);
    this.csvTitle.set(undefined);
    this.error.set('');
    this.dialog().nativeElement.scrollTop = 0;
    if (step === 'closed') this.model.set(initial());
  }
  async copy(area: HTMLTextAreaElement) {
    area.select();
    try {
      await navigator.clipboard.writeText(area.value);
      this.copied.set(area.value);
    } catch {
      this.copied.set(document.execCommand('copy') ? area.value : '');
    }
    if (this.copied() !== area.value)
      this.error.set(
        t('Copy the selected prompt manually.', 'Kopiér den markerede prompt manuelt.'),
      );
  }
  template(kind: string) {
    if (kind === 'CSV') return download('board.csv', csv(example));
    const schema = kind === 'JSON Schema';
    download(
      schema ? 'board.schema.json' : 'board.json',
      JSON.stringify(schema ? jsonSchema() : example, null, 2),
    );
  }
  async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    try {
      await action();
    } catch (e) {
      this.error.set((e as Error).message.slice(0, 400));
      this.dialog().nativeElement.scrollTop = 0;
    } finally {
      this.busy.set(false);
    }
  }
  async pick(list: FileList | null) {
    if (!list?.length || this.step() === 'ai') return;
    const all = Array.from(list);
    await this.run(async () => {
      check(all.length <= 289, t('Too many files', 'For mange filer'));
      if (this.step() === 'preview') {
        this.files.set(await attach(this.files(), all));
        return;
      }
      const boards = all.filter((f) => /\.(csv|json|zip)$/i.test(f.name));
      check(boards.length <= 1, t('Select one board at a time', 'Vælg ét spil ad gangen'));
      const [source] = boards;
      let media = all.filter((f) => f !== source);
      let raw = this.model().paste,
        title = this.csvTitle();
      if (source) {
        title = undefined;
        if (/\.zip$/i.test(source.name)) {
          const bundle = await unpack(source);
          raw = bundle.raw;
          media = media.concat(bundle.media);
        } else {
          check(
            source.size <= maxManifest,
            t('Board file exceeds 2 MiB', 'Spilfilen er større end 2 MiB'),
          );
          raw = await source.text();
          if (/\.csv$/i.test(source.name)) title = source.name.slice(0, -4);
        }
      }
      const files = await attach(source && this.model().paste ? new Map() : this.files(), media);
      this.files.set(files);
      this.csvTitle.set(title);
      this.f.paste().value.set(raw);
      if (raw) this.preview();
    });
  }
  preview() {
    const draft = parseBoard(this.model().paste, this.csvTitle());
    const c = draft.content;
    if (this.scope() === 'card')
      check(c.cards.length === 1, t('Expected one card', 'Forventede ét kort'));
    if (this.scope() === 'category')
      check(c.columns.length === 1, t('Expected one category', 'Forventede én kategori'));
    if (this.content() && this.scope() !== 'card') append(this.content()!, c);
    this.draft.set(draft);
    this.f.consent().value.set(false);
    this.step.set('preview');
    this.dialog().nativeElement.scrollTop = 0;
  }
  review() {
    return this.run(async () => this.preview());
  }
  apply() {
    return this.run(async () => {
      const draft = this.draft()!;
      if (this.links().length && !this.model().consent) return;
      const files = this.files();
      if (this.boardId()) {
        const added = await resolveFiles(this.boardId(), draft.content, files);
        if (this.scope() === 'card') this.selected.emit(added.cards[0]);
        else this.applied.emit(append(this.content()!, added));
        this.dialog().nativeElement.close();
        return;
      }
      const target = this.target();
      if (!target) {
        check(!this.model().target, t('Board unavailable', 'Spillet er ikke tilgængeligt'));
        location.assign('/edit/' + (await createPrivate(draft, files)));
        return;
      }
      append(target.content, draft.content);
      const boards = pb.collection('boards');
      const verifyTarget = async () => {
        const current = await boards.getOne<Board>(target.id);
        check(
          current.owner === user() && current.updated === target.updated,
          t('Board changed. Reload first.', 'Spillet er ændret. Genindlæs først.'),
        );
      };
      await verifyTarget();
      const added = await resolveFiles(target.id, draft.content, files);
      if (files.size) await verifyTarget();
      await boards.update(target.id, { content: append(target.content, added) });
      location.assign('/edit/' + target.id);
    });
  }
}
