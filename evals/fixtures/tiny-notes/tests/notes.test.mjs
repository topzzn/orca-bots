import test from 'node:test';
import assert from 'node:assert/strict';
import { NoteStore } from '../src/notes.mjs';

test('adds and lists notes with tag counts', () => {
  const store = new NoteStore();
  store.add({ title: 'First', tags: ['work', 'urgent'] });
  store.add({ title: 'Second', tags: ['work'] });
  assert.equal(store.list().length, 2);
  assert.deepEqual(store.tagCounts(), { urgent: 1, work: 2 });
});

test('archiving hides a note from the default list', () => {
  const store = new NoteStore();
  const id = store.add({ title: 'Archive me', tags: ['later'] });
  assert.equal(store.archive(id), true);
  assert.equal(store.list().length, 0);
  assert.equal(store.list({ includeArchived: true }).length, 1);
});
