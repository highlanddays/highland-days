import { z } from 'zod';
import { GROUND_LAYERS } from '../../config/ground';
import { AREA_ID_PATTERN, OBJECT_RULES } from '../../config/world';

const point = z.tuple([z.number(), z.number()]);
const polygon = z.array(point).min(3);
const line = z.array(point).min(2);
const material = z.enum(GROUND_LAYERS);
const value = z.union([z.string(), z.number(), z.boolean()]);
const edgeKind = z.enum(['slope', 'cliff']);
const rect = z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() });

const plateau = z.object({
  kind: z.literal('plateau'),
  points: polygon,
  height: z.number(),
  edge: edgeKind,
  width: z.number().positive().optional(),
  edges: z.array(z.object({ edge: edgeKind, points: polygon, width: z.number().positive().optional() })).optional(),
  carve: z.boolean().optional(),
});
const hill = z.object({
  kind: z.literal('hill'),
  x: z.number(),
  z: z.number(),
  rx: z.number().positive(),
  rz: z.number().positive(),
  height: z.number(),
  flat: z.number().min(0).max(0.95).optional(),
});
const pond = z.object({
  kind: z.literal('pond'),
  points: polygon,
  shore: material.optional(),
  shoreWidth: z.number().positive().optional(),
  depth: z.number().positive().optional(),
  spring: z.boolean().optional(),
});
const riverPoint = z.union([
  point,
  z.tuple([z.number(), z.number(), z.number().positive()]),
  z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()]),
  z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive(), z.number().int()]),
]);
const river = z.object({
  kind: z.literal('river'),
  points: z.array(riverPoint).min(2),
  valley: z.number().positive().optional(),
  width: z.number().positive().optional(),
  depth: z.number().positive().optional(),
  shore: material.optional(),
  shoreWidth: z.number().positive().optional(),
});
const coast = z.object({
  kind: z.literal('coast'),
  points: polygon,
  beach: z.number().positive().optional(),
  shelf: z.number().positive().optional(),
  depth: z.number().positive().optional(),
});
const path = z.object({ kind: z.literal('path'), points: line, width: z.number().positive(), material });
const patch = z.object({ kind: z.literal('patch'), points: polygon, material, soft: z.number().positive().optional() });
const field = z.object({ kind: z.literal('field'), ...rect.shape });
const flowers = z.object({ kind: z.literal('flowers'), points: polygon.optional(), density: z.number().min(0).max(1) });

export const shapeSchema = z.discriminatedUnion('kind', [plateau, hill, pond, river, coast, path, patch, field, flowers]);

const objectKind = z.enum(Object.keys(OBJECT_RULES) as [keyof typeof OBJECT_RULES, ...(keyof typeof OBJECT_RULES)[]]);

export const vectorObjectSchema = z.object({
  id: z.number().int().optional(),
  kind: objectKind,
  name: z.string().default(''),
  x: z.number(),
  y: z.number(),
  w: z.number().min(0).default(0),
  h: z.number().min(0).default(0),
  props: z.record(z.string(), value).default({}),
});

export const vectorAreaSchema = z.object({
  id: z.string().regex(AREA_ID_PATTERN),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  base: material.default('grass'),
  settings: z.record(z.string(), value).default({}),
  shapes: z.array(shapeSchema),
  collisions: z.array(rect).default([]),
  objects: z.array(vectorObjectSchema).default([]),
});

export type VectorShape = z.infer<typeof shapeSchema>;
export type RiverShape = z.infer<typeof river>;
export type VectorArea = z.infer<typeof vectorAreaSchema>;
export type VectorAreaInput = z.input<typeof vectorAreaSchema>;

const chunkSchema = z.object({
  cx: z.number().int().nonnegative(),
  cz: z.number().int().nonnegative(),
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
  heights: z.string(),
  splat: z.string(),
});

const placedObject = vectorObjectSchema.required({ id: true });

export const bakedAreaSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(AREA_ID_PATTERN),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  cell: z.number().positive(),
  chunk: z.number().positive(),
  layers: z.array(z.string()),
  settings: z.record(z.string(), value),
  grid: z.object({ terrain: z.string(), levels: z.string(), farmable: z.string(), ledges: z.string(), flow: z.string(), sea: z.string() }),
  chunks: z.array(chunkSchema),
  collisions: z.array(rect),
  objects: z.array(placedObject),
});

export type BakedArea = z.infer<typeof bakedAreaSchema>;

const gridSchema = bakedAreaSchema.shape.grid;

export const farSchema = z.object({
  x0: z.number().nonnegative().optional(),
  z0: z.number().nonnegative().optional(),
  cell: z.number().positive(),
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
  heights: z.string(),
  splat: z.string(),
  water: z.string(),
});

export const gridChunks = (width: number, height: number, chunk: number): { cx: number; cz: number }[] =>
  Array.from({ length: Math.ceil(height / chunk) }, (_, cz) =>
    Array.from({ length: Math.ceil(width / chunk) }, (_, cx) => ({ cx, cz })),
  ).flat();

export const streamIndexSchema = bakedAreaSchema
  .omit({ version: true, grid: true, chunks: true })
  .extend({
    version: z.literal(2),
    far: farSchema.optional(),
    shore: z.boolean().optional(),
    farRegion: z.number().positive().optional(),
    models: z.array(z.string()).optional(),
    chunks: z
      .array(z.object({ cx: z.number().int().nonnegative(), cz: z.number().int().nonnegative() }))
      .min(1)
      .optional(),
  })
  .transform((v) => ({ ...v, chunks: v.chunks ?? gridChunks(v.width, v.height, v.chunk) }));

export const streamChunkSchema = chunkSchema.extend({
  grid: gridSchema,
  objects: z.array(placedObject).optional(),
  collisions: z.array(rect).optional(),
});

export type StreamIndex = z.infer<typeof streamIndexSchema>;
export type FarData = z.infer<typeof farSchema>;
export const farRegionSchema = z.object({ far: farSchema, landmarks: z.array(placedObject) });

export type StreamChunk = z.infer<typeof streamChunkSchema>;
export type FarRegionData = z.infer<typeof farRegionSchema>;
export type PlacedObject = z.infer<typeof placedObject>;
export type PlacedRect = z.infer<typeof rect>;
