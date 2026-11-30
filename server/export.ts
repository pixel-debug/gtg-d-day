import { timingSafeEqual } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { dietaryPreferenceLabels, isValidCpf, isValidPhone } from '../shared/rsvp.ts';
import { readConfig } from './config.ts';
import { decryptCpf, decryptPhone } from './crypto.ts';
import type { RsvpRecord } from './rsvp.ts';

export interface ExportRecord extends RsvpRecord {
  participantId: string;
}

export function exportPasswordMatches(password: string, expected: string): boolean {
  const passwordBytes = Buffer.from(password);
  const expectedBytes = Buffer.from(expected);
  return (
    expectedBytes.length >= 32 &&
    passwordBytes.length === expectedBytes.length &&
    timingSafeEqual(passwordBytes, expectedBytes)
  );
}

function promptForExportPassword(): Promise<string | null> {
  const input = process.stdin;
  const output = process.stdout;
  if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('A senha deve ser digitada em um terminal interativo.');
  }

  return new Promise((resolve) => {
    let password = '';
    const finish = (result: string | null) => {
      input.off('data', onData);
      input.off('end', onEnd);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
      resolve(result);
    };
    const onEnd = () => finish(null);
    const onData = (chunk: Buffer | string) => {
      for (const character of chunk.toString()) {
        if (character === '\u0003' || character === '\u0004') {
          finish(null);
          return;
        }
        if (character === '\r' || character === '\n') {
          finish(password);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          if (password.length > 0) {
            password = password.slice(0, -1);
            output.write('\b \b');
          }
          continue;
        }
        if (character >= ' ' && character <= '~') {
          password += character;
          output.write('*');
        }
      }
    };

    output.write('Senha para exportar CPFs: ');
    input.setRawMode(true);
    input.resume();
    input.on('data', onData);
    input.once('end', onEnd);
  });
}

function csvCell(value: string): string {
  // Neutralize spreadsheet formulas, including names prefixed with whitespace.
  const safe = /^\s*[=+\-@]/u.test(value) || /^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function createCsv(records: ExportRecord[], key: Buffer): string {
  const rows = records.map((record) => {
    let cpf = '';
    let phone = '';
    if (record.attending && record.adcMember === false) {
      if (!record.cpfEncrypted) throw new Error('CPF obrigatório ausente no registro.');
      cpf = decryptCpf(record.cpfEncrypted, key, record.participantId);
      if (!isValidCpf(cpf)) throw new Error('CPF descriptografado inválido.');
      if (record.phoneEncrypted) {
        phone = decryptPhone(record.phoneEncrypted, key, record.participantId);
        if (!isValidPhone(phone)) throw new Error('Telefone descriptografado inválido.');
      }
    }
    return [
      record.name,
      record.attending ? 'Sim' : 'Não',
      record.adcMember === null ? '' : record.adcMember ? 'Sim' : 'Não',
      phone,
      cpf,
      record.dietaryPreference === null ? '' : dietaryPreferenceLabels[record.dietaryPreference],
    ]
      .map(csvCell)
      .join(';');
  });
  return (
    '\uFEFF' +
    [
      'Nome;Vai ao churrasco;Sócio do Clube de Campo;Telefone;CPF;Preferência alimentar',
      ...rows,
    ].join('\r\n') +
    '\r\n'
  );
}

export async function writeCsv(
  records: ExportRecord[],
  key: Buffer,
  output: string,
): Promise<void> {
  // Finish every decryption before creating a plaintext file.
  const csv = createCsv(records, key);
  await writeFile(output, csv, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== '--output' || !args[1]?.toLowerCase().endsWith('.csv')) {
    console.error('Uso: npm run export:rsvps -- --output "C:\\pasta-protegida\\presencas.csv"');
    process.exitCode = 1;
    return;
  }
  const expectedPassword = process.env.CPF_EXPORT_PASSWORD;
  if (!expectedPassword || Buffer.byteLength(expectedPassword) < 32) {
    console.error(
      'Configure CPF_EXPORT_PASSWORD no .env com pelo menos 32 caracteres. Consulte o README para gerar uma senha segura.',
    );
    process.exitCode = 1;
    return;
  }
  let enteredPassword: string | null;
  try {
    enteredPassword = await promptForExportPassword();
  } catch (error: unknown) {
    console.error(
      error instanceof Error ? error.message : 'Não foi possível solicitar a senha no terminal.',
    );
    process.exitCode = 1;
    return;
  }
  if (enteredPassword === null) {
    console.error('Exportação cancelada.');
    process.exitCode = 1;
    return;
  }
  if (!exportPasswordMatches(enteredPassword, expectedPassword)) {
    console.error('Senha incorreta. Exportação cancelada.');
    process.exitCode = 1;
    return;
  }

  console.warn(
    'Atenção: o CSV conterá nomes, telefones e CPFs legíveis. Use uma pasta privada, fora do repositório e de pastas sincronizadas.',
  );
  try {
    const config = readConfig();
    const client = new pg.Client({
      connectionString: config.connectionString,
      connectionTimeoutMillis: 10_000,
    });
    let records: ExportRecord[];
    try {
      await client.connect();
      await client.query('BEGIN READ ONLY');
      const result = await client.query<ExportRecord>(`
        SELECT participant_id AS "participantId", name, attending,
          adc_member AS "adcMember", cpf_encrypted AS "cpfEncrypted",
          dietary_preference AS "dietaryPreference", phone_encrypted AS "phoneEncrypted",
          phone_hash AS "phoneHash"
        FROM gtg_rsvps
        ORDER BY name, participant_id
      `);
      records = result.rows;
      await client.query('COMMIT');
    } finally {
      await client.end();
    }
    await writeCsv(records, config.encryptionKey, resolve(args[1]));
    console.info(
      `Exportação concluída: ${records.length} resposta(s). Proteja o arquivo e exclua-o após o uso autorizado.`,
    );
  } catch (error: unknown) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST') {
      console.error('O arquivo já existe. Escolha outro nome; nenhum arquivo foi sobrescrito.');
    } else {
      console.error(
        'Exportação não concluída. Verifique conexão, tabela, chave de criptografia e permissão na pasta de destino. Dados sensíveis omitidos.',
      );
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
