import { rawContent } from '../../content';
import { npcFileSchema, type NpcDef } from './schema';

export const npcDefs = (): NpcDef[] => npcFileSchema.parse(rawContent['npcs/warga.json']).npcs;
