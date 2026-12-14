import { rawContent } from '../../content';
import { emoteFileSchema, type EmoteDef } from './schema';

export const emoteDefs = (): EmoteDef[] => emoteFileSchema.parse(rawContent['emotes.json']).emotes;
