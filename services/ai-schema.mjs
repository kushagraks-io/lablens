import { z } from 'zod';

export const aiRequest = z
  .object({
    pages: z
      .array(
        z
          .object({
            page: z.number().int().min(1).max(30),
            text: z.string().max(45000),
          })
          .strict(),
      )
      .min(1)
      .max(30),
  })
  .strict()
  .refine(
    (body) =>
      body.pages.reduce((total, page) => total + page.text.length, 0) <= 45000,
  );

export const aiResult = z
  .object({
    collectionDate: z.string().nullable(),
    laboratory: z.string().max(160).nullable(),
    measurements: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(100),
            value: z.number().nullable(),
            unit: z.string().max(40).nullable(),
            low: z.number().nullable(),
            high: z.number().nullable(),
            qualifier: z.enum(['<', '>', '≤', '≥']).nullable(),
            page: z.number().int().min(1).max(30),
            snippet: z.string().min(1).max(500),
          })
          .strict(),
      )
      .max(180),
  })
  .strict();
