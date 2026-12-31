import { Group, Vector3 } from 'three';
import { AVATAR, CHARACTER, SLEEP, SWIM, WATER_FX } from '../../config/world';
import { profile } from '../../render/look';
import type { Appearance, RegionColors } from './appearance';
import { createCharacter, type Character, type EmoteFrame } from './character';
import type { EmoteId, Legs } from './pose';
import type { FaceLook, Mood } from './face';
import { calmTime } from './pose';
import { bodyYaw, type PlayerMotion } from './logic';
import { ankleAt, followHeight, footSpot, grounded, stepFoot, swinging, type Feet, type Follow, type Surface } from './stance';

export interface AvatarInfo {
  body: string;
  vrm: boolean;
  materials: number;
  regions: number;
  meshes: number;
  bones: number;
  height: number;
  apose: number;
  anim: string | null;
  emote: EmoteId | null;
  arm: number;
  nod: number;
  turn: number;
  thigh: number;
  knee: number;
  seat: number;
  legs: Legs;
  face: FaceLook & { mood: Mood; talking: boolean };
}

export class PlayerView {
  readonly object = new Group();
  private character: Character | null = null;
  private yaw = 0;

  get facingYaw(): number {
    return this.yaw;
  }
  private follow: Follow | null = null;
  private feet: Feet | null = null;
  private wet = 0;
  private tilt = 0;
  private texture: number | null = null;
  private face: { mood: Mood; talking: boolean } = { mood: 'neutral', talking: false };
  emote: EmoteFrame | null = null;
  lying = false;

  constructor() {
    this.object.name = 'player';
  }

  async setLook(look: Appearance): Promise<void> {
    this.texture = profile().texture;
    const next = await createCharacter(look, { shared: true });
    this.character?.dispose();
    this.character = next;
    this.object.add(next.root);
    next.setWet(this.wet);
    next.setFace(this.face.mood, this.face.talking);
  }

  apply(motion: PlayerMotion, ground: number, dt: number | null, lift = 0, surface: Surface | null = null): void {
    const target = bodyYaw(motion);
    const diff = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
    const step =
      dt === null
        ? Math.abs(diff)
        : Math.max(Math.abs(diff) * (1 - Math.exp(-CHARACTER.turnEase * dt)), Math.min(CHARACTER.turnSpeed * dt * 0.15, Math.abs(diff)));
    this.yaw += Math.sign(diff) * Math.min(Math.abs(diff), step);
    const goal = this.lying ? SLEEP.pitch : motion.anim === 'swim' ? SWIM.pitch : 0;
    const floor = surface && !this.lying && grounded(motion.anim) ? surface : null;
    const level = floor && motion.anim === 'idle' ? this.lowest(motion, floor, ground) : ground;
    this.follow = followHeight(this.follow, level, motion.x, motion.y, dt, WATER_FX.sink);
    const { height } = this.follow;
    this.object.position.set(motion.x, height + lift, motion.y);
    this.tilt = dt === null ? goal : this.tilt + (goal - this.tilt) * Math.min(1, dt * SWIM.blend);
    if (!this.character) return;
    const root = this.character.root;
    const back = SWIM.hip * Math.sin(this.tilt);
    root.rotation.order = 'YXZ';
    root.rotation.set(this.tilt, this.yaw, 0);
    root.position.set(-Math.sin(this.yaw) * back, SWIM.hip * (1 - Math.cos(this.tilt)), -Math.cos(this.yaw) * back);
    const gaitTime = (motion.anim === 'walk' || motion.anim === 'run') && motion.gait !== undefined ? motion.gait : motion.animTime;
    this.character.play(motion.anim, this.lying ? calmTime(motion.animTime) : gaitTime, dt, this.emote, (pose, legs) => {
      if (!floor) {
        this.feet = null;
        return null;
      }
      const spot = (side: 'left' | 'right') => {
        const ahead = swinging(motion.anim, gaitTime, side) ? AVATAR.feet.ahead : 0;
        return stepFoot(this.feet?.[side] ?? null, footSpot(floor, legs, this.at(motion), side, ankleAt(pose, legs, side).z, ahead), dt);
      };
      this.feet = { left: spot('left'), right: spot('right') };
      return { body: height, feet: this.feet };
    });
  }

  private at(motion: PlayerMotion): { x: number; z: number; yaw: number } {
    return { x: motion.x, z: motion.y, yaw: this.yaw };
  }

  private lowest(motion: PlayerMotion, floor: Surface, ground: number): number {
    const legs = this.character?.legs;
    if (!legs) return ground;
    return Math.min(
      footSpot(floor, legs, this.at(motion), 'left', 0, 0).floor,
      footSpot(floor, legs, this.at(motion), 'right', 0, 0).floor,
    );
  }

  get stale(): boolean {
    return this.texture !== null && this.texture !== profile().texture;
  }

  setColors(colors: RegionColors): void {
    this.character?.setColors(colors);
  }

  setFace(mood: Mood, talking: boolean): void {
    this.face = { mood, talking };
    this.character?.setFace(mood, talking);
  }

  head(): { at: Vector3; forward: Vector3 } | null {
    const bone = this.character?.vrm.humanoid.getNormalizedBoneNode('head');
    if (!bone) return null;
    this.object.updateMatrixWorld(true);
    const at = bone.getWorldPosition(new Vector3()).add(new Vector3(0, CHARACTER.faceLift, 0));
    return { at, forward: new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)) };
  }

  resetFace(): void {
    this.character?.resetFace();
  }

  avatar(): AvatarInfo | null {
    return this.character?.info() ?? null;
  }

  get pitch(): number {
    return this.tilt;
  }

  setWet(amount: number): void {
    this.wet = amount;
    this.character?.setWet(amount);
  }
}
