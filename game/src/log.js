// log.js — the discovery log: the ship's journal, shown on screen and in
// screenshots. Every entry carries the mission clock time, a kind, and text.
export const LOG_KINDS = {
  info: '#9fb4e8',
  find: '#ffd166',
  good: '#7fe08a',
  warn: '#ff8a7a',
  artifact: '#e0aaff',
};

export function createLog(maxEntries = 9) {
  return {
    entries: [],
    maxEntries,
    add(kind, text, clockText) {
      this.entries.push({ kind, text: String(text).slice(0, 180), at: clockText });
      if (this.entries.length > this.maxEntries) {
        this.entries.splice(0, this.entries.length - this.maxEntries);
      }
    },
    clear() {
      this.entries.length = 0;
    },
  };
}
