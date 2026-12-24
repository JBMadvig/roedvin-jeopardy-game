import { t } from './common';

export interface Side {
  text: string;
  kind: string;
  url: string;
  asset: string;
  missing?: string;
  start: number;
  end: number;
}
export interface Card {
  notes?: string;
  question: Side;
  answer: Side;
  points: number;
}
export interface Content {
  columns: string[];
  rows: number[];
  cards: Card[];
  font: string;
  size: number;
  rules: { manual: boolean; penalty: boolean; retry: boolean };
}
export interface Board {
  id: string;
  owner: string;
  shared: boolean;
  reusable?: boolean;
  updated?: string;
  title: string;
  content: Content;
}
export function side(): Side {
  return { text: '', kind: '', url: '', asset: '', start: 0, end: 0 };
}
export function card(): Card {
  return { question: side(), answer: side(), points: 0 };
}
export function category(i: number) {
  return t('Category ', 'Kategori ') + (i + 1);
}
export function blank(): Content {
  return {
    columns: Array.from({ length: 5 }, (_, i) => category(i)),
    rows: [100, 200, 300, 400, 500],
    cards: Array.from({ length: 25 }, card),
    font: 'sans',
    size: 48,
    rules: { manual: false, penalty: false, retry: false },
  };
}
export function fontFamily(font: string) {
  return font === 'bold' ? 'var(--display)' : font === 'serif' ? 'Georgia,serif' : 'inherit';
}
export function youtubeId(url: string) {
  try {
    const u = new URL(url);
    const id =
      u.hostname === 'youtu.be'
        ? u.pathname.slice(1)
        : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(u.hostname)
          ? u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|embed)\/(.+)/)?.[1]
          : '';
    return id && /^[\w-]{11}$/.test(id) ? id : '';
  } catch {
    return '';
  }
}
export function mediaLink(kind: string, url: string) {
  const link = URL.parse(url);
  if (
    !link ||
    link.protocol !== 'https:' ||
    link.username ||
    link.password ||
    link.href.length > 4096 ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(link.hostname) ||
    /\.(?:local|localhost|internal|lan)$/i.test(link.hostname) ||
    (kind === 'youtube' && (!youtubeId(url) || link.port))
  )
    return null;
  return link.href;
}
export function validSide(s: Side) {
  if (!s.kind) return true;
  const source = s.asset || mediaLink(s.kind, s.url);
  return !!source && (s.kind === 'image' || (s.start >= 0 && (!s.end || s.end > s.start)));
}
