import { z } from 'zod';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

export const flightSchema = z.object({
  area: z.string().regex(/^[a-z0-9_]+$/),
  speed: z.number().positive(),
  fog: z.object({ near: z.number().positive(), far: z.number().positive() }).optional(),
  keys: z.array(z.object({ at: vec3, look: vec3 })).min(4),
});

export type FlightData = z.infer<typeof flightSchema>;
