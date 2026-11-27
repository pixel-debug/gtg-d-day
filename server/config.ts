import { z } from 'zod';

const environmentSchema = z.object({
  DATABASE_URL: z
    .url()
    .refine((value) => ['postgres:', 'postgresql:'].includes(new URL(value).protocol)),
  CPF_ENCRYPTION_KEY: z
    .string()
    .regex(/^[A-Za-z0-9+/]{43}=$/)
    .refine(
      (value) =>
        Buffer.from(value, 'base64').length === 32 &&
        Buffer.from(value, 'base64').toString('base64') === value,
    ),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(10).default(2),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().min(1).default('127.0.0.1'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export function readConfig(environment: NodeJS.ProcessEnv = process.env) {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(
      `Configuração inválida: ${[...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))].join(', ')}.`,
    );
  }
  return {
    connectionString: parsed.data.DATABASE_URL,
    encryptionKey: Buffer.from(parsed.data.CPF_ENCRYPTION_KEY, 'base64'),
    poolMax: parsed.data.DB_POOL_MAX,
    port: parsed.data.PORT,
    host: parsed.data.HOST,
    production: environment.VERCEL === '1' || parsed.data.NODE_ENV === 'production',
    serverless: environment.VERCEL === '1',
  };
}

export type ServerConfig = ReturnType<typeof readConfig>;
