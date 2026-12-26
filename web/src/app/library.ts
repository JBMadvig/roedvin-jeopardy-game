import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { form, FormField } from '@angular/forms/signals';
import { pb, rooms, t, user } from './common';
import { blank, Board, Card } from './board';

import { Transfer } from './transfer';
import { duplicate, exportBoard } from './board-files';

interface Rating {
  id: string;
  board: string;
  stars: number;
}
interface Listing extends Pick<Board, 'id' | 'owner' | 'title' | 'reusable' | 'updated'> {
  width: number;
  height: number;
  average: number;
  votes: number;
  recent: number;
}
type BoardRef = Pick<Board, 'id' | 'title'>;
type BoardAction = { board: BoardRef } & (
  { kind: 'export' | 'delete' } | { kind: 'sessions'; codes: string[] }
);

function preview(width: number, height: number, cards?: Card[]) {
  const columns = Math.min(width, 5);
  const rows = Math.min(height, 5);
  return {
    headers: Array(columns),
    cells: Array.from({ length: columns * rows }, (_, index) => {
      if (!cards) return true;
      const { question } = cards[Math.floor(index / columns) * width + (index % columns)];
      return !!(question.text || question.kind);
    }),
    extraColumns: width - columns,
    extraRows: height - rows,
  };
}

@Component({
  imports: [Transfer, RouterLink, FormField],
  templateUrl: './library.html',
  styleUrl: './library.css',
})
export class Library {
  t = t;
  user = user;
  route = inject(ActivatedRoute);
  query = toSignal(this.route.queryParamMap, { requireSync: true });
  trending = this.route.snapshot.routeConfig?.path === 'templates';
  shared = computed(() => this.trending || this.query().has('public'));
  games = signal<{ board: string; code: string }[]>([]);
  sessions = computed(() => {
    const groups = new Map<string, string[]>();
    for (const { board, code } of this.games()) {
      if (!groups.has(board)) groups.set(board, []);
      groups.get(board)!.push(code);
    }
    return groups;
  });
  dialog = viewChild.required<ElementRef<HTMLDialogElement>>('boardDialog');
  pending = signal<BoardAction | null>(null);
  boards = signal<Board[]>([]);
  templates = signal<Listing[]>([]);
  ratings = signal(new Map<string, Rating>());
  formats = ['json', 'csv', 'zip'] as const;
  items = computed(() => {
    const community = this.templates();
    const publicBoards = this.trending
      ? community
          .filter((b) => b.reusable)
          .sort((a, b) => b.recent - a.recent || b.average - a.average || b.votes - a.votes)
      : community;
    if (this.shared())
      return publicBoards.map((b) => ({
        ...b,
        shared: true,
        ...preview(b.width, b.height),
      }));
    const summaries = new Map(community.map((s) => [s.id, s]));
    return this.boards().map((b) => ({
      ...b,
      width: b.content.columns.length,
      height: b.content.rows.length,
      ...preview(b.content.columns.length, b.content.rows.length, b.content.cards),
      average: summaries.get(b.id)?.average ?? 0,
      votes: summaries.get(b.id)?.votes ?? 0,
    }));
  });
  action = signal('');
  title = signal('');
  input = form(this.title);
  error = signal('');
  busy = signal(false);
  constructor() {
    this.load();
  }
  async load() {
    this.busy.set(true);
    try {
      const [boards, games, templates, ratings] = await Promise.all([
        pb.collection('boards').getFullList<Board>({
          sort: '-updated',
          filter: pb.filter('owner = {:me}', { me: user() }),
        }),
        rooms(),
        pb.collection('templates').getFullList<Listing>({ sort: '-updated' }),
        pb.collection('ratings').getFullList<Rating>(),
      ]);
      this.boards.set(boards);
      this.templates.set(templates);
      this.ratings.set(new Map(ratings.map((r) => [r.board, r])));
      this.games.set(games);
    } catch {
      this.error.set(t('Could not load boards.', 'Kunne ikke hente spil.'));
    } finally {
      this.busy.set(false);
    }
  }
  async create() {
    if (!this.title().trim() || this.busy()) return;
    this.busy.set(true);
    try {
      const b = await pb
        .collection('boards')
        .create({ owner: user(), title: this.title().trim(), shared: false, content: blank() });
      location.assign('/edit/' + b.id);
    } catch {
      this.error.set(t('Could not create board.', 'Kunne ikke oprette spil.'));
      this.busy.set(false);
    }
  }
  async run(id: string, task: () => Promise<void>) {
    if (this.action()) return;
    this.action.set(id);
    this.error.set('');
    try {
      await task();
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.action.set('');
    }
  }
  async rate(board: string, stars: number) {
    await this.run(board, async () => {
      const previous = this.ratings().get(board);
      const ratings = pb.collection('ratings');
      const rating = previous
        ? await ratings.update<Rating>(previous.id, { stars })
        : await ratings.create<Rating>({ stars, board, voter: user() });
      this.ratings.update((all) => new Map(all).set(board, rating));
      const next = await pb.collection('templates').getOne<Listing>(board);
      this.templates.update((all) => all.map((t) => (t.id === board ? next : t)));
    });
  }
  copy(id: string) {
    return this.run(id, async () => location.assign('/edit/' + (await duplicate(id))));
  }
  open(request: BoardAction) {
    this.error.set('');
    this.pending.set(request);
    this.dialog().nativeElement.showModal();
  }
  confirm(request: BoardAction, format?: 'json' | 'csv' | 'zip') {
    const { id } = request.board;
    return this.run(id, async () => {
      if (request.kind === 'export') {
        if (!format) return;
        await exportBoard(id, format);
      } else if (request.kind === 'sessions') {
        const response = await fetch('/game/rooms/' + id, {
          method: 'DELETE',
          headers: { Authorization: pb.authStore.token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ codes: request.codes }),
        });
        if (!response.ok)
          throw new Error(
            t(
              'Could not delete sessions. Refresh the list.',
              'Kunne ikke slette sessioner. Genindlæs listen.',
            ),
          );
        this.games.update((games) => games.filter((g) => !request.codes.includes(g.code)));
      } else {
        await pb.collection('boards').delete(id);
        this.boards.update((all) => all.filter((board) => board.id !== id));
        this.templates.update((all) => all.filter((board) => board.id !== id));
      }
      this.dialog().nativeElement.close();
    });
  }
}
