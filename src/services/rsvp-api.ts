import { meSchema, savedRsvpSchema, type RsvpInput, type SavedRsvp } from '../../shared/rsvp.ts';

export class DuplicateRsvpError extends Error {}

async function request(path: string, options?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { ...options, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw new Error('Não foi possível conectar. Confira sua conexão e tente novamente.');
  }
  if (!response.ok) {
    if (response.status === 429)
      throw new Error('Uma pausa na brasa. Tente novamente em um minuto.');
    if (response.status === 409) throw new DuplicateRsvpError();
    if (response.status === 422)
      throw new Error(
        'Confira o nome, a resposta, a preferência alimentar e o CPF antes de enviar.',
      );
    if (response.status === 428)
      throw new Error('Habilite cookies e recarregue a página antes de responder.');
    throw new Error('Não foi possível salvar ou carregar sua resposta. Tente novamente.');
  }
  try {
    return await response.json();
  } catch {
    throw new Error('O servidor enviou uma resposta inesperada. Tente novamente.');
  }
}

export async function getRsvp(signal: AbortSignal): Promise<SavedRsvp | null> {
  const parsed = meSchema.safeParse(await request('/api/me', { signal }));
  if (!parsed.success)
    throw new Error('Não foi possível conferir a resposta salva. Tente novamente.');
  return parsed.data.rsvp;
}

export async function saveRsvp(input: RsvpInput): Promise<SavedRsvp> {
  const parsed = savedRsvpSchema.safeParse(
    await request('/api/rsvp', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }),
  );
  if (!parsed.success)
    throw new Error('Não foi possível confirmar o salvamento. Recarregue a página para conferir.');
  return parsed.data;
}
