import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

function encrypt(
  value: string,
  key: Buffer,
  participantId: string,
  field: 'cpf' | 'phone',
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`gtg-rsvp:${field}:v1:${participantId}`, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [
    'v1',
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
}

function decrypt(
  envelope: string,
  key: Buffer,
  participantId: string,
  field: 'cpf' | 'phone',
): string {
  const [version, iv, tag, ciphertext, extra] = envelope.split(':');
  if (version !== 'v1' || !iv || !tag || !ciphertext || extra !== undefined) {
    throw new Error('Formato de dado criptografado inválido.');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAAD(Buffer.from(`gtg-rsvp:${field}:v1:${participantId}`, 'utf8'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

export function encryptCpf(cpf: string, key: Buffer, participantId: string): string {
  return encrypt(cpf, key, participantId, 'cpf');
}

// Server-only: the HTTP API never decrypts or returns CPFs.
export function decryptCpf(envelope: string, key: Buffer, participantId: string): string {
  return decrypt(envelope, key, participantId, 'cpf');
}

export function encryptPhone(phone: string, key: Buffer, participantId: string): string {
  return encrypt(phone, key, participantId, 'phone');
}

export function decryptPhone(envelope: string, key: Buffer, participantId: string): string {
  return decrypt(envelope, key, participantId, 'phone');
}

export function phoneFingerprint(phone: string, key: Buffer): string {
  const lookupKey = createHmac('sha256', key).update('gtg-rsvp:phone:lookup-key:v1').digest();
  return createHmac('sha256', lookupKey).update(phone, 'utf8').digest('hex');
}
