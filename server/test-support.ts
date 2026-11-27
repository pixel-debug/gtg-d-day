import { assertRsvpAvailable, type RsvpRecord, type RsvpStore } from './rsvp.ts';

export function memoryStore(): RsvpStore & { records: Map<string, RsvpRecord> } {
  const records = new Map<string, RsvpRecord>();
  return {
    records,
    async get(id) {
      return records.get(id) ?? null;
    },
    async update(id, change) {
      const current = records.get(id) ?? null;
      const record = change(current);
      assertRsvpAvailable(
        record,
        current,
        [...records].filter(([otherId]) => otherId !== id).map(([, other]) => other),
      );
      records.set(id, record);
      return record;
    },
    async close() {},
  };
}
