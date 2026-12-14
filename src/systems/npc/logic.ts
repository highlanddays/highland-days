import { NPC } from '../../config/world';
import type { Appearance, AvatarRegion, RegionColors } from '../../entities/player/appearance';
import { BLINK_LENGTH, blinkAt } from '../../entities/player/face';
import type { Direction } from '../../entities/player/logic';
import type { AvatarPalette } from '../outfits/schema';
import type { NpcDef } from './schema';

export interface NpcPlace {
  x: number;
  y: number;
  facing: Direction;
}

export interface Anchors {
  objects: readonly { kind: string; x: number; y: number; w: number; h: number; props: Readonly<Record<string, unknown>> }[];
  spawns: Readonly<Record<string, { x: number; y: number }>>;
}

export function npcColors(def: Pick<NpcDef, 'colors'>, palette: AvatarPalette): RegionColors {
  const colors: RegionColors = {};
  for (const [region, id] of Object.entries(def.colors) as [AvatarRegion, string][]) {
    const swatch = palette.regions[region].find((s) => s.id === id);
    if (swatch) colors[region] = swatch.color;
  }
  return colors;
}

export const missingColors = (def: Pick<NpcDef, 'colors'>, palette: AvatarPalette): string[] =>
  (Object.entries(def.colors) as [AvatarRegion, string][])
    .filter(([region, id]) => !palette.regions[region].some((s) => s.id === id))
    .map(([region, id]) => `${region}:${id}`);

export const npcLook = (def: NpcDef, palette: AvatarPalette): Appearance => ({ body: def.body, colors: npcColors(def, palette) });

export function anchorOf(area: Anchors, id: string): { x: number; y: number } | null {
  const mark = area.objects.find((o) => o.kind === 'npc_anchor' && o.props.id === id);
  if (mark) return { x: mark.x + mark.w / 2, y: mark.y + mark.h / 2 };
  return area.spawns[id] ?? null;
}

export function npcPlace(def: Pick<NpcDef, 'anchor' | 'offset' | 'facing'>, area: Anchors): NpcPlace | null {
  const at = anchorOf(area, def.anchor);
  return at ? { x: at.x + def.offset[0], y: at.y + def.offset[1], facing: def.facing } : null;
}

export function npcSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

export interface NpcReach {
  show: number;
  shadow: number;
  max: number;
}

export function npcVisibility(distances: readonly number[], reach: NpcReach): { shown: boolean; shadow: boolean }[] {
  const picked = new Set(
    distances
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d <= reach.show)
      .sort((a, b) => a.d - b.d || a.i - b.i)
      .slice(0, reach.max)
      .map(({ i }) => i),
  );
  return distances.map((d, i) => ({ shown: picked.has(i), shadow: picked.has(i) && d <= reach.shadow }));
}

export const npcIdleTime = (elapsed: number, seed: number): number => (elapsed + seed * NPC.idleCycle) % NPC.idleCycle;

export function npcFaceStart(id: string): number {
  let start = npcSeed(`${id}:face`) * NPC.faceSpread;
  while (blinkAt(start) > 0) start += BLINK_LENGTH;
  return start;
}
