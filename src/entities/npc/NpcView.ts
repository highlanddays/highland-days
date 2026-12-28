import { Group, Vector3 } from 'three';
import { CHARACTER, NPC } from '../../config/world';
import type { Appearance } from '../player/appearance';
import { createCharacter, type Character } from '../player/character';
import type { AvatarInfo } from '../player/Player';
import { yawOf, type Direction } from '../player/logic';
import { profile } from '../../render/look';
import type { Mood } from '../player/face';

const npcTexture = (): number => Math.min(profile().texture, NPC.texture);

export interface NpcSpot {
  id: string;
  look: Appearance;
  x: number;
  y: number;
  facing: Direction;
  faceStart: number;
}

export class NpcView {
  readonly object = new Group();
  readonly spot: NpcSpot;
  private character: Character | null = null;
  private shadow = true;
  private texture: number | null = null;
  private posed = false;
  private still = false;

  constructor(spot: NpcSpot) {
    this.spot = spot;
    this.object.name = `npc:${spot.id}`;
  }

  get stale(): boolean {
    return this.texture !== null && this.texture !== npcTexture();
  }

  async load(): Promise<void> {
    const texture = npcTexture();
    this.texture = texture;
    const next = await createCharacter(this.spot.look, {
      shared: true,
      faceStart: this.spot.faceStart,
      texture,
      cull: NPC.cull,
    });
    this.character?.dispose();
    this.character = next;
    this.posed = false;
    next.root.rotation.y = yawOf(this.spot.facing);
    this.object.add(next.root);
    next.setShadow(this.shadow);
  }

  show(ground: number, time: number, dt: number | null, shadow: boolean, animate = true): void {
    this.object.position.set(this.spot.x, ground, this.spot.y);
    if (shadow !== this.shadow) {
      this.shadow = shadow;
      this.character?.setShadow(shadow);
    }
    this.still = !animate;
    if (!this.character || (!animate && this.posed && dt !== null)) return;
    this.character.play('idle', time, dt);
    this.posed = true;
  }

  get animating(): boolean {
    return !this.still;
  }

  head(): { at: Vector3; forward: Vector3 } | null {
    const bone = this.character?.vrm.humanoid.getNormalizedBoneNode('head');
    if (!bone) return null;
    this.object.updateMatrixWorld(true);
    const yaw = yawOf(this.spot.facing);
    const at = bone.getWorldPosition(new Vector3()).add(new Vector3(0, CHARACTER.faceLift, 0));
    return { at, forward: new Vector3(Math.sin(yaw), 0, Math.cos(yaw)) };
  }

  resetFace(): void {
    this.character?.resetFace();
  }

  setFace(mood: Mood, talking: boolean): void {
    this.character?.setFace(mood, talking);
    this.posed = false;
  }

  get shadows(): boolean {
    return this.shadow;
  }

  avatar(): AvatarInfo | null {
    return this.character?.info() ?? null;
  }

  dispose(): void {
    this.character?.dispose();
    this.character = null;
    this.object.removeFromParent();
  }
}
