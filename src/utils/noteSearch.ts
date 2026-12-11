import type { Note } from '../types';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const noteMatches = (
  note: Pick<Note, 'title' | 'content' | 'tag'>,
  query: string,
  tag: string | null,
  tagLabel: string,
): boolean => {
  if (tag && note.tag !== tag) return false;
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const text = normalize([note.title, note.content, note.tag, tagLabel].join(' '));
  return terms.every(term => text.includes(term));
};
