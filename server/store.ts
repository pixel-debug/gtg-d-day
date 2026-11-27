import pg from 'pg';
import type { ServerConfig } from './config.ts';
import type { RsvpRecord, RsvpStore } from './rsvp.ts';

const columns =
  'name, attending, adc_member AS "adcMember", dietary_preference AS "dietaryPreference", cpf_encrypted AS "cpfEncrypted"';

export async function createStore(config: ServerConfig): Promise<RsvpStore> {
  const pool = new pg.Pool({
    connectionString: config.connectionString,
    max: config.poolMax,
    min: 0,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', () => console.error('Falha em conexão ociosa com Postgres.'));
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('gtg_rsvps_schema_v1', 0))",
      );
      await client.query(`
        CREATE TABLE IF NOT EXISTS gtg_rsvps (
          participant_id TEXT PRIMARY KEY,
          name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
          attending BOOLEAN NOT NULL,
          adc_member BOOLEAN,
          cpf_encrypted TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CHECK (
            (attending = false AND adc_member IS NULL AND cpf_encrypted IS NULL)
            OR (attending = true AND adc_member IS NOT NULL AND (
              (adc_member = true AND cpf_encrypted IS NULL)
              OR (adc_member = false AND cpf_encrypted IS NOT NULL)
            ))
          )
        )
      `);
      await client.query(`
        ALTER TABLE gtg_rsvps ADD COLUMN IF NOT EXISTS dietary_preference TEXT
          CHECK (dietary_preference IS NULL OR (dietary_preference IN ('omnivore', 'vegetarian', 'vegan') AND attending))
      `);
      await client.query('COMMIT');
    } catch (error: unknown) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    await pool.end();
    throw error;
  }
  return {
    async get(participantId) {
      const result = await pool.query<RsvpRecord>(
        `SELECT ${columns} FROM gtg_rsvps WHERE participant_id = $1`,
        [participantId],
      );
      return result.rows[0] ?? null;
    },
    async update(participantId, change) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // Serializes both first submissions and edits for the same anonymous participant.
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
          participantId,
        ]);
        const result = await client.query<RsvpRecord>(
          `SELECT ${columns} FROM gtg_rsvps WHERE participant_id = $1`,
          [participantId],
        );
        const record = change(result.rows[0] ?? null);
        await client.query(
          `
          INSERT INTO gtg_rsvps (participant_id, name, attending, adc_member, cpf_encrypted, dietary_preference)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (participant_id) DO UPDATE SET
            name = EXCLUDED.name, attending = EXCLUDED.attending,
            adc_member = EXCLUDED.adc_member, cpf_encrypted = EXCLUDED.cpf_encrypted,
            dietary_preference = EXCLUDED.dietary_preference,
            updated_at = now()
        `,
          [
            participantId,
            record.name,
            record.attending,
            record.adcMember,
            record.cpfEncrypted,
            record.dietaryPreference,
          ],
        );
        await client.query('COMMIT');
        return record;
      } catch (error: unknown) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
