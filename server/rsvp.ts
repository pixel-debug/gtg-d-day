import { rsvpInputSchema, type DietaryPreference, type SavedRsvp } from '../shared/rsvp.ts';
import { encryptCpf } from './crypto.ts';

export interface RsvpRecord {
  name: string;
  attending: boolean;
  adcMember: boolean | null;
  dietaryPreference: DietaryPreference | null;
  cpfEncrypted: string | null;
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

export function publicRsvp(record: RsvpRecord): SavedRsvp {
  return {
    name: record.name,
    attending: record.attending,
    adcMember: record.adcMember,
    dietaryPreference: record.dietaryPreference,
    cpfStored: record.cpfEncrypted !== null,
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
    };
  });
  return publicRsvp(record);
}
