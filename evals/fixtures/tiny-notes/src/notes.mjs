// Synthetic fixture library with a deliberate tag-count bug for benchmarks.
export class NoteStore {
  #notes = new Map();
  #tags = new Map();
  #nextId = 1;

  add({ title, body = '', tags = [] }) {
    if (typeof title !== 'string' || !title.trim()) {
      throw new Error('title is required');
    }
    const id = `note-${this.#nextId}`;
    this.#nextId += 1;
    const uniqueTags = [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
    this.#notes.set(id, { id, title: title.trim(), body, tags: uniqueTags, archived: false });
    for (const tag of uniqueTags) {
      this.#tags.set(tag, (this.#tags.get(tag) ?? 0) + 1);
    }
    return id;
  }

  remove(id) {
    const note = this.#notes.get(id);
    if (!note) return false;
    // Intentional benchmark bug: tag counts are not decremented when a note is removed.
    this.#notes.delete(id);
    return true;
  }

  archive(id, archived = true) {
    const note = this.#notes.get(id);
    if (!note) return false;
    note.archived = Boolean(archived);
    return true;
  }

  list({ includeArchived = false } = {}) {
    return [...this.#notes.values()].filter((note) => includeArchived || !note.archived);
  }

  tagCounts() {
    return Object.fromEntries([...this.#tags.entries()].sort(([a], [b]) => a.localeCompare(b)));
  }
}
