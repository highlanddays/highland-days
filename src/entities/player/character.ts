import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm';
import {
  Box3,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  NoColorSpace,
  Quaternion,
  TextureLoader,
  Vector3,
  type Object3D,
  type Texture,
  type Vector4,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { AVATAR, WATER_FX } from '../../config/world';
import { assetUrl } from '../../core/assetUrl';
import { ktx2Loader, modelPath } from '../../render/ktx2';
import type { Appearance, AvatarBody, RegionColors } from './appearance';
import type { AvatarInfo } from './Player';
import type { PlayerAnim } from './logic';
import { armDrop, restPose } from './apose';
import { blendPose, poseOf, smooth, type Pose, type PoseBone } from './pose';
import { boneLocal, loadAccessories, place } from './accessories';
import { REGION_FRAGMENT, emptyTints, readRegionInfo, regionTints, type RegionInfo } from './regions';

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'] as const;
const SEGMENTS = ['Proximal', 'Intermediate', 'Distal'] as const;
const POSE_BONES: readonly PoseBone[] = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  ...(['left', 'right'] as const).flatMap((side) =>
    (['UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot', 'Fingers'] as const).map((limb): PoseBone => `${side}${limb}`),
  ),
];

const humanBones = (bone: PoseBone): VRMHumanBoneName[] => {
  const fingers = /^(left|right)Fingers$/.exec(bone);
  if (!fingers) return [bone as VRMHumanBoneName];
  return FINGERS.flatMap((f) => SEGMENTS.map((s) => `${fingers[1] ?? 'left'}${f}${s}` as VRMHumanBoneName));
};

let loader: GLTFLoader | null = null;

function vrmLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2Loader());
    loader.register((parser) => new VRMLoaderPlugin(parser));
  }
  return loader;
}

export const avatarFile = (body: AvatarBody): string => `avatars/base-${body}`;

export interface LoadedAvatar {
  vrm: VRM;
  regions: RegionInfo | null;
  mask: Texture | null;
}

async function loadMask(body: AvatarBody): Promise<Texture> {
  const texture = await new TextureLoader().loadAsync(assetUrl(`models/${avatarFile(body)}-regions.png`));
  texture.flipY = false;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = NoColorSpace;
  return texture;
}

export async function loadAvatar(body: AvatarBody): Promise<LoadedAvatar> {
  const gltf = await vrmLoader().loadAsync(assetUrl(modelPath(avatarFile(body))));
  const vrm = (gltf.userData as { vrm?: VRM }).vrm;
  if (!vrm) throw new Error(`model ${body} bukan VRM`);
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  const regions = readRegionInfo((gltf.parser.json as { extras?: unknown }).extras);
  return { vrm, regions, mask: regions ? await loadMask(body) : null };
}

interface Tinted {
  material: MeshStandardMaterial;
  lit: Color;
}

function recolor(material: MeshStandardMaterial, mask: Texture, tints: Vector4[]): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.regionMap = { value: mask };
    shader.uniforms.regionTints = { value: tints };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform sampler2D regionMap;\nuniform vec4 regionTints[${tints.length}];\nvoid main() {`)
      .replace('#include <map_fragment>', REGION_FRAGMENT);
  };
  material.customProgramCacheKey = () => 'avatar-regions';
  material.needsUpdate = true;
}

export interface Character {
  root: Object3D;
  vrm: VRM;
  play(anim: PlayerAnim, time: number, dt: number | null): void;
  setWet(amount: number): void;
  setColors(colors: RegionColors): void;
  info(): AvatarInfo;
}

export async function createCharacter(look: Appearance): Promise<Character> {
  const [{ vrm, regions, mask }, worn] = await Promise.all([loadAvatar(look.body), loadAccessories(look.accessories ?? [])]);
  const tints = emptyTints();
  if (regions) regionTints(regions, look.colors, tints);
  const humanoid = vrm.humanoid;
  vrm.scene.updateMatrixWorld(true);
  const shoulder = humanoid.getRawBoneNode('leftUpperArm');
  const elbow = humanoid.getRawBoneNode('leftLowerArm');
  const apose = shoulder && elbow ? armDrop(shoulder.getWorldPosition(new Vector3()), elbow.getWorldPosition(new Vector3())) : 0;
  const rest = restPose(apose);
  const head = humanoid.getRawBoneNode('head');
  const fitted = head ? worn.map(({ item, object }) => ({ object, local: boneLocal(item.fit[look.body], head.matrixWorld) })) : [];
  const tinted: Tinted[] = [];
  let meshes = 0;
  const seen = new Set<MeshStandardMaterial>();
  vrm.scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    meshes++;
    node.castShadow = true;
    node.frustumCulled = false;
    const list = (Array.isArray(node.material) ? node.material : [node.material]) as unknown[];
    for (const material of list)
      if (material instanceof MeshStandardMaterial && !seen.has(material)) {
        seen.add(material);
        if (mask) recolor(material, mask, tints);
        tinted.push({ material, lit: material.color.clone() });
      }
  });
  const nodes = POSE_BONES.map((bone) => ({
    bone,
    targets: humanBones(bone)
      .map((name) => humanoid.getNormalizedBoneNode(name))
      .filter((n) => n !== null),
  }));
  const body = new Group();
  body.add(vrm.scene);
  const root = new Group();
  root.add(body);
  const turn = new Quaternion();
  const applyPose = (pose: Pose) => {
    for (const { bone, targets } of nodes) {
      rest.apply(bone, pose.bones[bone] ?? [0, 0, 0], turn);
      for (const node of targets) node.quaternion.copy(turn);
    }
  };
  applyPose(poseOf('idle', 0));
  vrm.update(0);
  vrm.scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(vrm.scene, true);
  const scale = AVATAR.height[look.body] / Math.max(0.01, box.max.y - box.min.y);
  body.scale.setScalar(scale);
  const ground = -box.min.y * scale;
  body.position.y = ground;
  for (const { object, local } of fitted) {
    place(object, local);
    head?.add(object);
  }
  root.updateMatrixWorld(true);
  const hips = humanoid.getNormalizedBoneNode('hips');
  const drop = hips ? Math.max(0, hips.getWorldPosition(new Vector3()).y - AVATAR.acts.sit.seat) : 0;

  let current: PlayerAnim | null = null;
  let from: Pose | null = null;
  let shown: Pose | null = null;
  let span: number = AVATAR.blend;
  const dry = new Color('#ffffff');
  const wet = new Color(WATER_FX.wetTint);
  const mix = new Color();
  return {
    root,
    vrm,
    info() {
      root.updateMatrixWorld(true);
      const size = new Box3().setFromObject(vrm.scene, true);
      return {
        body: look.body,
        vrm: true,
        materials: tinted.length,
        regions: regions?.regions.length ?? 0,
        accessories: fitted.map(({ object }) => object.name.replace(/^aksesori-/, '')),
        meshes,
        height: (size.max.y - size.min.y) / root.scale.y,
        apose,
        anim: current,
        thigh: shown?.bones.leftUpperLeg?.[0] ?? 0,
        knee: shown?.bones.leftLowerLeg?.[0] ?? 0,
        seat: shown?.seat ?? 0,
      };
    },
    setWet(amount) {
      mix.copy(dry).lerp(wet, amount * WATER_FX.wetAmount);
      for (const t of tinted) t.material.color.copy(t.lit).multiply(mix);
    },
    setColors(colors) {
      if (regions) regionTints(regions, colors, tints);
    },
    play(anim, time, dt) {
      if (anim !== current) {
        from = dt === null ? null : shown;
        span = (shown?.seat ?? 0) > 0.5 ? AVATAR.acts.sit.rise : AVATAR.blend;
        current = anim;
      }
      const target = poseOf(anim, time);
      const k = from ? smooth(time / span) : 1;
      if (k >= 1) from = null;
      shown = from ? blendPose(from, target, k) : target;
      applyPose(shown);
      body.position.y = ground + shown.lift - (shown.seat ?? 0) * drop;
      vrm.update(dt ?? 0);
      if (dt === null) vrm.springBoneManager?.reset();
    },
  };
}
