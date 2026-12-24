import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { form, FormField } from '@angular/forms/signals';
import { pb, rooms, t, user } from './common';
import { blank, Board } from './board';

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
@Component({ imports: [Transfer, RouterLink, FormField], templateUrl: './library.html' })
export class Library {
  t = t;
  user = user;
  route = inject(ActivatedRoute);
  query = toSignal(this.route.queryParamMap, { requireSync: true });
  trending = this.route.snapshot.routeConfig?.path === 'templates';
  shared = computed(() => this.trending || this.query().has('public'));
  games = signal<{ board: string; code: string }[]>([]);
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
        headers: Array(b.width),
        cells: Array(b.width * b.height).fill(true),
      }));
    const summaries = new Map(community.map((s) => [s.id, s]));
    return this.boards().map((b) => ({
      ...b,
      width: b.content.columns.length,
      height: b.content.rows.length,
      headers: b.content.columns,
      cells: b.content.cards.map((c) => !!(c.question.text || c.question.kind)),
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
  saveFile(id: string, format: 'json' | 'csv' | 'zip') {
    return this.run(id, () => exportBoard(id, format));
  }
  async remove(b: Pick<Board, 'id' | 'title'>) {
    if (
      !confirm(
        t('Delete this board and its media?', 'Slet spillet og dets medier?') + ' ' + b.title,
      )
    )
      return;
    try {
      await pb.collection('boards').delete(b.id);
      await this.load();
    } catch {
      this.error.set(t('Delete failed.', 'Kunne ikke slette.'));
    }
  }
}
