import type { GameScene } from '../engine/engine';
import { BootScene } from './BootScene';
import { PreloadScene } from './PreloadScene';
import { TitleScene } from './TitleScene';
import { WorldScene } from './WorldScene';

export { SCENE, type SceneKey } from './keys';
export type { WorldScene } from './WorldScene';

export function createScenes(): { scenes: GameScene[]; world: WorldScene; title: TitleScene; preload: PreloadScene } {
  const world = new WorldScene();
  const title = new TitleScene(world);
  const preload = new PreloadScene(world);
  return { scenes: [new BootScene(), preload, title, world], world, title, preload };
}
