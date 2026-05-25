import { z } from 'zod';

export const customAIClientSchema = z.object({
  name: z.string().min(1, 'Nom requis').max(120),
  company: z.string().max(120).optional().default(''),
  email: z.string().email('Email invalide').max(254),
  phone: z.string().min(1, 'Téléphone requis').max(30),
});

export const customAIFeatureSchema = z.object({
  id: z.string().min(1).max(50),
  name: z.string().min(1).max(160),
  phase: z.string().max(30),
  dev: z.number().nonnegative(),
});

export const customAISubmitSchema = z.object({
  reference: z.string().min(1).max(50),
  locale: z.enum(['fr', 'en']),
  client: customAIClientSchema,
  volume: z.number().int().positive().max(100000),
  totalDev: z.number().nonnegative(),
  totalMonthly: z.number().nonnegative(),
  fixedMonthly: z.number().nonnegative(),
  perRequest: z.number().nonnegative(),
  features: z.array(customAIFeatureSchema).min(1, 'Au moins un module requis').max(100),
});

export type CustomAISubmitInput = z.infer<typeof customAISubmitSchema>;
