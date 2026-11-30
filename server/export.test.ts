import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, readdir, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { encryptCpf, encryptPhone, phoneFingerprint } from './crypto.ts';
import { createCsv, exportPasswordMatches, writeCsv, type ExportRecord } from './export.ts';

const key = randomBytes(32);
const participantId = 'export-fixture';
const cpf = '01234567890';
const phone = '11912345678';
const exportPassword = randomBytes(32).toString('base64url');
const record: ExportRecord = {
  participantId,
  name: 'Pessoa "Teste"; Exemplo',
  attending: true,
  adcMember: false,
  dietaryPreference: null,
  cpfEncrypted: encryptCpf(cpf, key, participantId),
  phoneEncrypted: encryptPhone(phone, key, participantId),
  phoneHash: phoneFingerprint(phone, key),
};

test('export password requires a sufficiently long exact match', () => {
  assert.equal(exportPasswordMatches(exportPassword, exportPassword), true);
  assert.equal(exportPasswordMatches('wrong-password', exportPassword), false);
  assert.equal(exportPasswordMatches(exportPassword, 'short'), false);
});

test('CSV decrypts non-member CPF, escapes names and omits internal fields', () => {
  const csv = createCsv(
    [
      record,
      { ...record, name: 'Sócia Teste', adcMember: true, cpfEncrypted: null },
      { ...record, name: 'Ausente Teste', attending: false, adcMember: null, cpfEncrypted: null },
    ],
    key,
  );
  assert.ok(
    csv.startsWith(
      '\uFEFFNome;Vai ao churrasco;Sócio do Clube de Campo;Telefone;CPF;Preferência alimentar\r\n',
    ),
  );
  assert.ok(
    csv.includes('"Pessoa ""Teste""; Exemplo";"Sim";"Não";"11912345678";"01234567890";""\r\n'),
  );
  assert.ok(csv.includes('"Sócia Teste";"Sim";"Sim";""'));
  assert.ok(csv.includes('"Ausente Teste";"Não";"";""'));
  assert.equal(csv.includes(participantId), false);
  assert.equal(csv.includes(record.cpfEncrypted!), false);
  assert.equal(csv.includes(record.phoneEncrypted!), false);
  assert.equal(csv.includes(record.phoneHash!), false);
  assert.throws(() => createCsv([record], randomBytes(32)));
  assert.throws(() => createCsv([{ ...record, cpfEncrypted: null }], key));
  assert.throws(() => createCsv([{ ...record, phoneEncrypted: 'invalid' }], key));
  assert.ok(
    createCsv([{ ...record, phoneEncrypted: null, phoneHash: null }], key).includes(
      '"";"01234567890"',
    ),
  );
});

test('CSV neutralizes formula-like names and quotes line breaks', () => {
  for (const name of ['=1+1', '+SUM(1)', '-1+1', '@SUM(1)', '  =1+1', '\t=1+1']) {
    assert.ok(createCsv([{ ...record, name }], key).includes(`"'${name}"`));
  }
  assert.ok(createCsv([{ ...record, name: 'Pessoa\nTeste' }], key).includes('"Pessoa\nTeste"'));
});

test('export refuses overwrites and creates no file when decryption fails', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'gtg-export-test-'));
  const output = join(directory, 'synthetic.csv');
  context.after(async () => {
    for (const name of await readdir(directory)) await unlink(join(directory, name));
    await rmdir(directory);
  });
  await assert.rejects(writeCsv([record], randomBytes(32), output));
  assert.deepEqual(await readdir(directory), []);
  await writeCsv([record], key, output);
  const csv = await readFile(output, 'utf8');
  assert.ok(csv.includes(cpf));
  await assert.rejects(writeCsv([], key, output), { code: 'EEXIST' });
  assert.equal(await readFile(output, 'utf8'), csv);
});
