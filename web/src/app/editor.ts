import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CdkDrag, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { form, FormField } from '@angular/forms/signals';
import { blank, Board, card, category, Content, Side, side, validSide } from './board';
import { pb, present, t, user } from './common';
import { Face } from './face';

interface Asset {
  id: string;
  file: string;
}

@Component({
  imports: [FormField, Face, CdkDrag, CdkDragHandle, CdkDropList],
  templateUrl: './editor.html',
  host: { '(window:beforeunload)': 'beforeLeave($event)' },
})
export class Editor {
  t = t;
  Math = Math;
  id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  data = signal({ title: '', shared: false, content: blank() });
  fields = form(this.data);
  content = computed(() => this.data().content);
  saved = signal('');
  dirty = computed(() => !!this.saved() && JSON.stringify(this.data()) !== this.saved());
  assets = signal<Asset[]>([]);
  draft = signal(card());
  edit = form(this.draft);
  index = signal(0);
  tab = signal<'question' | 'answer'>('question');
  face = computed(() => this.draft()[this.tab()]);
  valid = computed(() => validSide(this.draft().question) && validSide(this.draft().answer));
  error = signal('');
  uploadError = signal('');
  busy = signal(false);
  uploading = signal(false);
  preview = signal(false);
  constructor() {
    this.load();
  }
  beforeLeave(event: Event) {
    if (this.dirty()) event.preventDefault();
  }
  canLeave() {
    return !this.dirty() || confirm(t('Discard unsaved changes?', 'Kassér ændringer?'));
  }
  async load() {
    try {
      const { title, owner, shared, content } = await pb
        .collection('boards')
        .getOne<Board>(this.id);
      if (owner !== user()) throw new Error();
      this.data.set({ title, shared, content });
      this.saved.set(JSON.stringify(this.data()));
      this.assets.set(
        await pb
          .collection('assets')
          .getFullList<Asset>({ filter: pb.filter('board={:id}', { id: this.id }) }),
      );
    } catch {
      this.error.set(t('Unable to open the editor.', 'Kunne ikke åbne redigering.'));
    }
  }
  async save(play = false) {
    const payload = this.data();
    const values = [...payload.content.rows, ...payload.content.cards.map((c) => c.points || 1)];
    if (
      !payload.title.trim() ||
      payload.title.length > 100 ||
      values.some((v) => !Number.isInteger(v) || v < 1 || v > 100000)
    ) {
      this.error.set(
        t(
          'Use a title of 1–100 characters and whole points from 1 to 100,000.',
          'Brug en titel på 1–100 tegn og hele point fra 1 til 100.000.',
        ),
      );
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await pb.collection('boards').update(this.id, payload);
      this.saved.set(JSON.stringify(payload));
      if (play) await present(this.id);
    } catch (e) {
      this.error.set(play ? (e as Error).message : t('Save failed.', 'Kunne ikke gemme.'));
    } finally {
      this.busy.set(false);
    }
  }
  change(fn: (b: Content) => void) {
    const content = structuredClone(this.content());
    fn(content);
    this.data.update((b) => ({ ...b, content }));
  }
  resize(columns: boolean, delta: number) {
    if (delta < 0 && !confirm(t('Remove the last group of cards?', 'Slet den sidste gruppe kort?')))
      return;
    this.change((b) => {
      const n = b.columns.length;
      if (columns) {
        for (let i = b.rows.length; i > 0; i--) {
          if (delta > 0) b.cards.splice(i * n, 0, card());
          else b.cards.splice(i * n - 1, 1);
        }
        if (delta > 0) b.columns.push(category(n));
        else b.columns.pop();
      } else if (delta > 0) {
        b.rows.push(b.rows.length * 100 + 100);
        b.cards.push(...Array.from({ length: n }, card));
      } else {
        b.rows.pop();
        b.cards.splice(-n);
      }
    });
  }
  moveColumn(from: number, to: number) {
    this.change((b) => {
      moveItemInArray(b.columns, from, to);
      b.rows.forEach((_, i) =>
        moveItemInArray(b.cards, i * b.columns.length + from, i * b.columns.length + to),
      );
    });
  }
  moveCard(from: number, to: number) {
    this.change((b) => {
      [b.cards[from], b.cards[to]] = [b.cards[to], b.cards[from]];
    });
  }
  open(i: number, dialog: HTMLDialogElement) {
    this.index.set(i);
    this.tab.set('question');
    this.draft.set(structuredClone(this.content().cards[i]));
    this.uploadError.set('');
    this.preview.set(false);
    dialog.showModal();
  }
  apply(dialog: HTMLDialogElement) {
    this.change((b) => (b.cards[this.index()] = this.draft()));
    this.close(dialog);
  }
  close(dialog: HTMLDialogElement) {
    this.preview.set(false);
    dialog.close();
  }
  patch(update: Partial<Side>) {
    this.draft.update((c) => ({ ...c, [this.tab()]: { ...this.face(), ...update } }));
  }
  kind(kind: string) {
    this.patch({ ...side(), kind, text: this.face().text });
  }
  choose(a: Asset) {
    const kind = /\.(jpe?g|png|gif|webp)$/i.test(a.file)
      ? 'image'
      : /\.(mp4|mov|webm)$/i.test(a.file)
        ? 'video'
        : 'audio';
    this.kind(kind);
    this.patch({ asset: a.id + '/' + a.file });
  }
  async upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.uploading.set(true);
    this.uploadError.set('');
    try {
      const a = await pb.collection('assets').create<Asset>({ board: this.id, file });
      this.assets.update((all) => [a, ...all]);
      this.choose(a);
    } catch {
      this.uploadError.set(
        t(
          'Upload failed. Check file type and size (250 MB max).',
          'Upload mislykkedes. Tjek filtype og størrelse (maks. 250 MB).',
        ),
      );
    } finally {
      this.uploading.set(false);
    }
  }
}
