import type { RsvpRecord, RsvpStore } from './rsvp.ts';

export function memoryStore(): RsvpStore & { records: Map<string, RsvpRecord> } {
  const records = new Map<string, RsvpRecord>();
  return {
    records,
    async get(id) {
      return records.get(id) ?? null;
    },
    async update(id, change) {
      const record = change(records.get(id) ?? null);
      records.set(id, record);
      return record;
    },
    async close() {},
  };
}
