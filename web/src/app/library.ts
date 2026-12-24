import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { form, FormField } from '@angular/forms/signals';
import { pb, present, rooms, t, user } from './common';
import { blank, Board } from './board';

@Component({ imports: [RouterLink, FormField], templateUrl: './library.html' })
export class Library {
  t = t;
  user = user;
  shared = signal(false);
  games = signal<{ board: string; code: string }[]>([]);
  boards = signal<Board[]>([]);
  hasBoards = computed(() =>
    this.boards().some((b) => (this.shared() ? b.shared : b.owner === user())),
  );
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
      const [boards, games] = await Promise.all([
        pb.collection('boards').getFullList<Board>({ sort: '-updated' }),
        rooms(),
      ]);
      this.boards.set(boards);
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
  async remove(b: Board) {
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
  async play(id: string) {
    try {
      await present(id);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
