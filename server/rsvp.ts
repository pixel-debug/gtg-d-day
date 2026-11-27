import { rsvpInputSchema, type DietaryPreference, type SavedRsvp } from '../shared/rsvp.ts';
import { decryptPhone, encryptCpf, encryptPhone, phoneFingerprint } from './crypto.ts';

export interface RsvpRecord {
  name: string;
  attending: boolean;
  adcMember: boolean | null;
  dietaryPreference: DietaryPreference | null;
  cpfEncrypted: string | null;
  phoneEncrypted: string | null;
  phoneHash: string | null;
}

export interface RsvpStore {
  get(participantId: string): Promise<RsvpRecord | null>;
  update(
    participantId: string,
    change: (current: RsvpRecord | null) => RsvpRecord,
  ): Promise<RsvpRecord>;
  close(): Promise<void>;
}

export class InputError extends Error {}

export class DuplicateRsvpError extends Error {}

function normalizeName(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/gu, ' ');
}

export function assertRsvpAvailable(
  record: Pick<RsvpRecord, 'name' | 'phoneHash'>,
  current: Pick<RsvpRecord, 'name' | 'phoneHash'> | null,
  others: Iterable<Pick<RsvpRecord, 'name' | 'phoneHash'>>,
): void {
  const normalized = normalizeName(record.name);
  const checkName = !current || normalized !== normalizeName(current.name);
  const checkPhone = record.phoneHash !== null && record.phoneHash !== current?.phoneHash;
  for (const other of others) {
    if (
      (checkName && normalized === normalizeName(other.name)) ||
      (checkPhone && record.phoneHash === other.phoneHash)
    ) {
      throw new DuplicateRsvpError();
    }
  }
}

export function publicRsvp(record: RsvpRecord, key: Buffer, participantId: string): SavedRsvp {
  return {
    name: record.name,
    attending: record.attending,
    adcMember: record.adcMember,
    dietaryPreference: record.dietaryPreference,
    cpfStored: record.cpfEncrypted !== null,
    phone: record.phoneEncrypted ? decryptPhone(record.phoneEncrypted, key, participantId) : null,
  };
}

export async function saveRsvp(
  store: RsvpStore,
  key: Buffer,
  participantId: string,
  body: unknown,
): Promise<SavedRsvp> {
  const parsed = rsvpInputSchema.safeParse(body);
  if (!parsed.success) throw new InputError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
  const input = parsed.data;
  const record = await store.update(participantId, (current) => {
    const needsCpf = input.attending && input.adcMember === false;
    const cpfEncrypted = needsCpf
      ? input.cpf
        ? encryptCpf(input.cpf, key, participantId)
        : (current?.cpfEncrypted ?? null)
      : null;
    if (needsCpf && !cpfEncrypted)
      throw new InputError('Informe o CPF para identificação no Clube de Campo.');
    const phoneEncrypted = needsCpf
      ? input.phone
        ? encryptPhone(input.phone, key, participantId)
        : (current?.phoneEncrypted ?? null)
      : null;
    const phoneHash = needsCpf
      ? input.phone
        ? phoneFingerprint(input.phone, key)
        : (current?.phoneHash ?? null)
      : null;
    if (needsCpf && (!phoneEncrypted || !phoneHash)) {
      throw new InputError('Informe o telefone com DDD.');
    }
    return {
      name: input.name,
      attending: input.attending,
      adcMember: input.adcMember,
      dietaryPreference: input.attending
        ? input.dietaryPreference === undefined
          ? (current?.dietaryPreference ?? null)
          : input.dietaryPreference
        : null,
      cpfEncrypted,
      phoneEncrypted,
      phoneHash,
    };
  });
  return publicRsvp(record, key, participantId);
}
