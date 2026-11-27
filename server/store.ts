import pg from 'pg';
import { isValidPhone } from '../shared/rsvp.ts';
import type { ServerConfig } from './config.ts';
import { decryptPhone, phoneFingerprint } from './crypto.ts';
import { assertRsvpAvailable, type RsvpRecord, type RsvpStore } from './rsvp.ts';

const columns =
  'name, attending, adc_member AS "adcMember", dietary_preference AS "dietaryPreference", cpf_encrypted AS "cpfEncrypted", phone_encrypted AS "phoneEncrypted", phone_hash AS "phoneHash"';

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
      await client.query(`
        ALTER TABLE gtg_rsvps ADD COLUMN IF NOT EXISTS phone_encrypted TEXT,
          ADD COLUMN IF NOT EXISTS phone_hash TEXT
      `);
      await client.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gtg_rsvps_phone_check'
                         AND conrelid = 'gtg_rsvps'::regclass) THEN
            ALTER TABLE gtg_rsvps ADD CONSTRAINT gtg_rsvps_phone_check CHECK (
              (phone_encrypted IS NULL AND phone_hash IS NULL)
              OR (phone_encrypted IS NOT NULL AND phone_hash IS NOT NULL
                  AND attending AND adc_member IS FALSE)
            );
          END IF;
        END;
        $$;
      `);
      const phones = await client.query<{
        participantId: string;
        phoneEncrypted: string;
        phoneHash: string;
      }>(`
        SELECT participant_id AS "participantId", phone_encrypted AS "phoneEncrypted",
          phone_hash AS "phoneHash"
        FROM gtg_rsvps WHERE phone_encrypted IS NOT NULL
      `);
      for (const record of phones.rows) {
        const phone = decryptPhone(
          record.phoneEncrypted,
          config.encryptionKey,
          record.participantId,
        );
        if (
          !isValidPhone(phone) ||
          phoneFingerprint(phone, config.encryptionKey) !== record.phoneHash
        ) {
          throw new Error('Dados de telefone ou chave de criptografia inválidos.');
        }
      }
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
        // Keep the duplicate check and write atomic across participants and API instances.
        await client.query('LOCK TABLE gtg_rsvps IN SHARE ROW EXCLUSIVE MODE');
        const result = await client.query<RsvpRecord>(
          `SELECT ${columns} FROM gtg_rsvps WHERE participant_id = $1`,
          [participantId],
        );
        const current = result.rows[0] ?? null;
        const record = change(current);
        const otherRecords = await client.query<Pick<RsvpRecord, 'name' | 'phoneHash'>>(
          'SELECT name, phone_hash AS "phoneHash" FROM gtg_rsvps WHERE participant_id <> $1',
          [participantId],
        );
        assertRsvpAvailable(record, current, otherRecords.rows);
        await client.query(
          `
          INSERT INTO gtg_rsvps (participant_id, name, attending, adc_member, cpf_encrypted, dietary_preference, phone_encrypted, phone_hash)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT (participant_id) DO UPDATE SET
            name = EXCLUDED.name, attending = EXCLUDED.attending,
            adc_member = EXCLUDED.adc_member, cpf_encrypted = EXCLUDED.cpf_encrypted,
            dietary_preference = EXCLUDED.dietary_preference,
            phone_encrypted = EXCLUDED.phone_encrypted, phone_hash = EXCLUDED.phone_hash,
            updated_at = now()
        `,
          [
            participantId,
            record.name,
            record.attending,
            record.adcMember,
            record.cpfEncrypted,
            record.dietaryPreference,
            record.phoneEncrypted,
            record.phoneHash,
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
