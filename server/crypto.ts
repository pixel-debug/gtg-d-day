import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export function encryptCpf(cpf: string, key: Buffer, participantId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`gtg-rsvp:cpf:v1:${participantId}`, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(cpf, 'utf8'), cipher.final()]);
  return [
    'v1',
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
}

// Server-only: the HTTP API never decrypts or returns CPFs.
export function decryptCpf(envelope: string, key: Buffer, participantId: string): string {
  const [version, iv, tag, ciphertext, extra] = envelope.split(':');
  if (version !== 'v1' || !iv || !tag || !ciphertext || extra !== undefined) {
    throw new Error('Formato de CPF criptografado inválido.');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAAD(Buffer.from(`gtg-rsvp:cpf:v1:${participantId}`, 'utf8'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
