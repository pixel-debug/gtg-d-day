import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { isValidCpf, isValidPhone } from '../shared/rsvp.ts';
import { readConfig } from './config.ts';
import { decryptCpf, decryptPhone, encryptCpf, encryptPhone, phoneFingerprint } from './crypto.ts';
import { DuplicateRsvpError, InputError, saveRsvp } from './rsvp.ts';
import { memoryStore } from './test-support.ts';

const cpf = '52998224725'; // Synthetic check-digit fixture; never sent to an external service.
const phone = '11912345678';
const otherPhone = '11987654321';
const key = randomBytes(32);

test('validates CPF digits, format and repeated/invalid values', () => {
  assert.equal(isValidCpf(cpf), true);
  assert.equal(isValidCpf('529.982.247-25'), true);
  for (const invalid of [
    '11111111111',
    '00000000000',
    '52998224724',
    '5299822472',
    'a52998224725',
  ]) {
    assert.equal(isValidCpf(invalid), false);
  }
});

test('validates Brazilian phone length and encrypts separately from CPF', () => {
  assert.equal(isValidPhone('(11) 91234-5678'), true);
  assert.equal(isValidPhone('(11) 2345-6789'), true);
  assert.equal(isValidPhone('1191234567x'), false);
  assert.equal(isValidPhone('123456789'), false);
  assert.equal(isValidPhone('5511912345678'), false);
  const encrypted = encryptPhone(phone, key, 'participant');
  assert.equal(encrypted.includes(phone), false);
  assert.equal(decryptPhone(encrypted, key, 'participant'), phone);
  assert.throws(() => decryptPhone(encrypted, key, 'other'));
  assert.throws(() => decryptCpf(encrypted, key, 'participant'));
  assert.equal(phoneFingerprint(phone, key), phoneFingerprint(phone, key));
  assert.notEqual(phoneFingerprint(phone, key), phoneFingerprint(phone, randomBytes(32)));
});

test('encrypts with random authenticated IVs and binds ciphertext to participant', () => {
  const encrypted = encryptCpf(cpf, key, 'participant');
  assert.notEqual(encrypted, encryptCpf(cpf, key, 'participant'));
  assert.equal(encrypted.includes(cpf), false);
  assert.equal(decryptCpf(encrypted, key, 'participant'), cpf);
  assert.throws(() => decryptCpf(encrypted, randomBytes(32), 'participant'));
  assert.throws(() => decryptCpf(encrypted, key, 'other'));
  const parts = encrypted.split(':');
  const tag = Buffer.from(parts[2]!, 'base64');
  tag[0] = tag[0]! ^ 1;
  parts[2] = tag.toString('base64');
  assert.throws(() => decryptCpf(parts.join(':'), key, 'participant'));
  assert.throws(() => decryptCpf('v2:bad', key, 'participant'));
});

test('requires CPF only for attending non-members and never returns the CPF', async () => {
  const store = memoryStore();
  const input = { name: 'Pessoa Teste', attending: true, adcMember: false, phone };
  await assert.rejects(saveRsvp(store, key, 'a', input), InputError);
  const result = await saveRsvp(store, key, 'a', { ...input, cpf });
  assert.deepEqual(result, { ...input, dietaryPreference: null, cpfStored: true });
  assert.equal(JSON.stringify(result).includes(cpf), false);
  assert.equal(decryptCpf(store.records.get('a')!.cpfEncrypted!, key, 'a'), cpf);
  await assert.rejects(saveRsvp(store, key, 'b', { ...input, cpf: '11111111111' }), InputError);
  await assert.rejects(saveRsvp(store, key, 'b', { ...input, adcMember: null }), InputError);
  await assert.rejects(saveRsvp(store, key, 'b', { ...input, adcMember: true, cpf }), InputError);
  await assert.rejects(
    saveRsvp(store, key, 'b', { ...input, attending: false, adcMember: null, cpf }),
    InputError,
  );
  assert.equal(store.records.size, 1);
});

test('preserves saved CPF on edit, clears it for members or declines, and requires it again', async () => {
  const store = memoryStore();
  const input = { name: 'Pessoa Teste', attending: true, adcMember: false, cpf, phone };
  await saveRsvp(store, key, 'a', input);
  const encrypted = store.records.get('a')!.cpfEncrypted;
  await saveRsvp(store, key, 'a', { name: 'Nome Corrigido', attending: true, adcMember: false });
  assert.equal(store.records.get('a')!.cpfEncrypted, encrypted);
  await saveRsvp(store, key, 'a', { name: input.name, attending: true, adcMember: true });
  assert.equal(store.records.get('a')!.cpfEncrypted, null);
  assert.equal(store.records.get('a')!.phoneEncrypted, null);
  assert.equal(store.records.get('a')!.phoneHash, null);
  await assert.rejects(
    saveRsvp(store, key, 'a', { name: input.name, attending: true, adcMember: false }),
    InputError,
  );
  await saveRsvp(store, key, 'a', input);
  await saveRsvp(store, key, 'a', { name: input.name, attending: false, adcMember: null });
  assert.equal(store.records.get('a')!.cpfEncrypted, null);
  assert.equal(store.records.size, 1);
});

test('rejects duplicate names across registrations and edits, but does not compare CPFs', async () => {
  const store = memoryStore();
  await saveRsvp(store, key, 'a', {
    name: 'José  da Silva',
    attending: true,
    adcMember: false,
    cpf,
    phone,
  });
  await assert.rejects(
    saveRsvp(store, key, 'b', {
      name: '  JOSE da   SILVA ',
      attending: true,
      adcMember: true,
    }),
    DuplicateRsvpError,
  );
  await saveRsvp(store, key, 'b', {
    name: 'Outra Pessoa',
    attending: true,
    adcMember: false,
    cpf,
    phone: otherPhone,
  });
  await assert.rejects(
    saveRsvp(store, key, 'b', { name: 'Jose da Silva', attending: false, adcMember: null }),
    DuplicateRsvpError,
  );
  assert.equal(store.records.get('b')?.name, 'Outra Pessoa');
  await saveRsvp(store, key, 'a', {
    name: 'JOSE da Silva',
    attending: true,
    adcMember: false,
  });
  assert.equal(store.records.size, 2);
});

test('allows existing duplicate names to be edited without changing their normalized name', async () => {
  const store = memoryStore();
  await saveRsvp(store, key, 'a', { name: 'Maria Souza', attending: false, adcMember: null });
  store.records.set('b', { ...store.records.get('a')!, name: 'MARIA SOUZA' });
  await saveRsvp(store, key, 'b', { name: 'Maria  Souza', attending: true, adcMember: true });
  assert.equal(store.records.get('b')?.attending, true);
  await assert.rejects(
    saveRsvp(store, key, 'c', { name: 'maria souza', attending: false, adcMember: null }),
    DuplicateRsvpError,
  );
});

test('requires a valid phone for non-members and rejects duplicate phones', async () => {
  const store = memoryStore();
  const input = { name: 'Pessoa Um', attending: true, adcMember: false, cpf };
  await assert.rejects(saveRsvp(store, key, 'a', { ...input, name: 'Pessoa', phone }), InputError);
  await assert.rejects(saveRsvp(store, key, 'a', input), InputError);
  await assert.rejects(saveRsvp(store, key, 'a', { ...input, phone: '123' }), InputError);
  const result = await saveRsvp(store, key, 'a', { ...input, phone: '(11) 91234-5678' });
  assert.equal(result.phone, phone);
  assert.equal(JSON.stringify([...store.records.values()]).includes(phone), false);
  await assert.rejects(
    saveRsvp(store, key, 'b', { ...input, name: 'Pessoa Dois', phone }),
    DuplicateRsvpError,
  );
  await assert.rejects(
    saveRsvp(store, key, 'b', {
      name: 'Pessoa Dois',
      attending: true,
      adcMember: true,
      phone,
    }),
    InputError,
  );
  await saveRsvp(store, key, 'b', { ...input, name: 'Pessoa Dois', phone: otherPhone });
  await assert.rejects(
    saveRsvp(store, key, 'b', { ...input, name: 'Pessoa Dois', phone }),
    DuplicateRsvpError,
  );
  assert.equal(store.records.size, 2);
  await saveRsvp(store, key, 'a', { ...input, phone });
});

test('older non-member records need a phone when edited', async () => {
  const store = memoryStore();
  const input = { name: 'Pessoa Teste', attending: true, adcMember: false, cpf, phone };
  await saveRsvp(store, key, 'a', input);
  store.records.set('a', { ...store.records.get('a')!, phoneEncrypted: null, phoneHash: null });
  await assert.rejects(
    saveRsvp(store, key, 'a', { name: input.name, attending: true, adcMember: false }),
    InputError,
  );
  const updated = await saveRsvp(store, key, 'a', {
    name: input.name,
    attending: true,
    adcMember: false,
    phone,
  });
  assert.equal(updated.phone, phone);
});

test('rejects invalid or missing configuration without exposing values', () => {
  const environment = {
    DATABASE_URL: 'postgresql://user:secret@localhost/test',
    CPF_ENCRYPTION_KEY: key.toString('base64'),
  };
  assert.equal(readConfig(environment).poolMax, 2);
  assert.throws(() => readConfig({ ...environment, CPF_ENCRYPTION_KEY: 'secret' }), {
    message: 'Configuração inválida: CPF_ENCRYPTION_KEY.',
  });
  assert.throws(() => readConfig({ CPF_ENCRYPTION_KEY: key.toString('base64') }), /DATABASE_URL/);
  assert.throws(
    () => readConfig({ ...environment, DATABASE_URL: 'https://example.com' }),
    /DATABASE_URL/,
  );
});
