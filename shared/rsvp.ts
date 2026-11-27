import { z } from 'zod';

export function normalizeCpf(value: string): string {
  return value.replace(/[.\-\s]/g, '');
}

export function isValidCpf(value: string): boolean {
  const digits = normalizeCpf(value);
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  for (const length of [9, 10]) {
    let sum = 0;
    for (let index = 0; index < length; index++) {
      sum += Number(digits[index]) * (length + 1 - index);
    }
    const check = ((sum * 10) % 11) % 10;
    if (check !== Number(digits[length])) return false;
  }
  return true;
}

export function normalizePhone(value: string): string {
  return value.replace(/[()\s-]/g, '');
}

export function isValidPhone(value: string): boolean {
  return /^\d{10,11}$/.test(normalizePhone(value));
}

const dietaryPreferenceSchema = z.enum(['omnivore', 'vegetarian', 'vegan']);
export type DietaryPreference = z.infer<typeof dietaryPreferenceSchema>;
export const dietaryPreferenceLabels: Record<DietaryPreference, string> = {
  omnivore: 'Come carne',
  vegetarian: 'Vegetariana',
  vegan: 'Vegana',
};

export const rsvpInputSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe seu nome.').max(120, 'Use até 120 caracteres.'),
    attending: z.boolean(),
    adcMember: z.boolean().nullable(),
    dietaryPreference: dietaryPreferenceSchema.nullable().optional(),
    cpf: z
      .string()
      .max(18)
      .transform(normalizeCpf)
      .refine(isValidCpf, 'Confira o CPF informado.')
      .optional(),
    phone: z
      .string()
      .max(20)
      .transform(normalizePhone)
      .refine(isValidPhone, 'Informe o telefone com DDD (10 ou 11 dígitos).')
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.attending &&
      value.adcMember === false &&
      value.name.split(/\s+/u).filter((part) => /\p{L}/u.test(part)).length < 2
    ) {
      context.addIssue({
        code: 'custom',
        path: ['name'],
        message: 'Informe nome e sobrenome.',
      });
    }
    if (!value.attending && value.dietaryPreference != null) {
      context.addIssue({
        code: 'custom',
        path: ['dietaryPreference'],
        message: 'A preferência alimentar é só para quem vai ao churrasco.',
      });
    }
    if (value.attending && value.adcMember === null) {
      context.addIssue({
        code: 'custom',
        path: ['adcMember'],
        message: 'Informe se é sócio do Clube de Campo.',
      });
    }
    if (!value.attending && value.adcMember !== null) {
      context.addIssue({
        code: 'custom',
        path: ['adcMember'],
        message: 'Vínculo com o Clube de Campo não é necessário para quem não vai.',
      });
    }
    if (value.cpf !== undefined && (!value.attending || value.adcMember !== false)) {
      context.addIssue({
        code: 'custom',
        path: ['cpf'],
        message: 'CPF é necessário apenas para não sócios que vão ao evento.',
      });
    }
    if (value.phone !== undefined && (!value.attending || value.adcMember !== false)) {
      context.addIssue({
        code: 'custom',
        path: ['phone'],
        message: 'Telefone é necessário apenas para não sócios que vão ao evento.',
      });
    }
  });

export const savedRsvpSchema = z.object({
  name: z.string(),
  attending: z.boolean(),
  adcMember: z.boolean().nullable(),
  dietaryPreference: dietaryPreferenceSchema.nullable(),
  cpfStored: z.boolean(),
  phone: z
    .string()
    .regex(/^\d{10,11}$/)
    .nullable(),
});

export const meSchema = z.object({ rsvp: savedRsvpSchema.nullable() });
export type RsvpInput = z.infer<typeof rsvpInputSchema>;
export type SavedRsvp = z.infer<typeof savedRsvpSchema>;
