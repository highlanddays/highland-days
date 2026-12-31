import { VRMHumanoid, VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName, type VRMHumanBones } from '@pixiv/three-vrm';
import {
  Box3,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  NoColorSpace,
  Quaternion,
  SkinnedMesh,
  TextureLoader,
  Vector3,
  Vector4,
  type Object3D,
  type Texture,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AVATAR, WATER_FX } from '../../config/world';
import { assetUrl } from '../../core/assetUrl';
import { ktx2Loader, modelPath } from '../../render/ktx2';
import type { Appearance, AvatarModel, RegionColors } from './appearance';
import {
  FACE_FRAGMENT,
  FACE_FRAGMENT_HEAD,
  FACE_NORMAL,
  FACE_VERTEX,
  FACE_VERTEX_HEAD,
  FaceRig,
  mouthMarks,
  readFaceMarks,
  type FaceLook,
  type FaceMarks,
  type Mood,
} from './face';
import type { AvatarInfo } from './Player';
import type { PlayerAnim } from './logic';
import { armDrop, restPose } from './apose';
import { DEFAULT_LEGS, blendPose, emotePose, poseOf, smooth, type EmoteId, type Legs, type Pose, type PoseBone } from './pose';
import { raiseFeet, type Feet } from './stance';
import { MAX_GAIN, REGION_FRAGMENT, emptyTints, readRegionInfo, regionTints, type RegionInfo } from './regions';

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

export const avatarFile = (look: AvatarModel): string => (look.model ? `avatars/${look.model}` : `avatars/base-${look.body}`);

export interface LoadedAvatar {
  vrm: VRM;
  regions: RegionInfo | null;
  mask: Texture | null;
  marks: FaceMarks | null;
}

async function loadMask(look: AvatarModel): Promise<Texture> {
  const texture = await new TextureLoader().loadAsync(assetUrl(`models/${avatarFile(look)}-regions.png`));
  texture.flipY = false;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = NoColorSpace;
  return texture;
}

export async function loadAvatar(look: AvatarModel, texture?: number): Promise<LoadedAvatar> {
  const gltf = await vrmLoader().loadAsync(assetUrl(modelPath(avatarFile(look), texture)));
  const vrm = (gltf.userData as { vrm?: VRM }).vrm;
  if (!vrm) throw new Error(`model ${avatarFile(look)} bukan VRM`);
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  const extras = (gltf.parser.json as { extras?: unknown }).extras;
  const regions = readRegionInfo(extras);
  return { vrm, regions, mask: regions ? await loadMask(look) : null, marks: readFaceMarks(extras) };
}

export interface AvatarRig {
  scene: Object3D;
  humanoid: VRMHumanoid;
  update(dt: number): void;
  springBoneManager?: { reset(): void } | null;
}

const shared = new Map<string, Promise<LoadedAvatar>>();

function sharedAvatar(look: AvatarModel, texture?: number): Promise<LoadedAvatar> {
  const key = modelPath(avatarFile(look), texture);
  let loading = shared.get(key);
  if (!loading) {
    loading = loadAvatar(look, texture);
    shared.set(key, loading);
    loading.catch(() => shared.delete(key));
  }
  return loading;
}

function cloneRig(source: VRM): AvatarRig {
  const scene = cloneScene(source.scene);
  scene.getObjectByName('VRMHumanoidRig')?.removeFromParent();
  scene.updateMatrixWorld(true);
  const bones: Partial<VRMHumanBones> = {};
  for (const [name, bone] of Object.entries(source.humanoid.rawHumanBones) as [VRMHumanBoneName, { node: Object3D } | undefined][]) {
    const node = bone ? scene.getObjectByName(bone.node.name) : undefined;
    if (node) bones[name] = { node };
  }
  const humanoid = new VRMHumanoid(bones as VRMHumanBones);
  scene.add(humanoid.normalizedHumanBonesRoot);
  return {
    scene,
    humanoid,
    update: () => {
      humanoid.update();
    },
  };
}

interface Tinted {
  material: MeshStandardMaterial;
  lit: Color;
}

const FACE = AVATAR.face;
const SPEC_AXES = new Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);

interface FaceUniforms {
  faceMatrix: { value: Matrix4 };
  faceEyes: { value: Vector4 };
  faceSize: { value: Vector4 };
  faceMouth: { value: Vector4 };
  faceLids: { value: Vector4 };
  faceLips: { value: Vector4 };
  faceSkin: { value: Color };
  faceLash: { value: Color };
  faceLip: { value: Color };
  faceInside: { value: Color };
  faceTongue: { value: Color };
}

function faceUniforms(mark: FaceMarks): FaceUniforms {
  return {
    faceMatrix: { value: new Matrix4() },
    faceEyes: { value: new Vector4(...mark.eyes) },
    faceSize: { value: new Vector4(mark.eye[0], mark.eye[1], mark.front ?? FACE.front, mark.keep ?? 0) },
    faceMouth: { value: new Vector4(...mouthMarks(mark)) },
    faceLids: { value: new Vector4() },
    faceLips: { value: new Vector4() },
    faceSkin: { value: new Color(mark.skin ?? FACE.skin) },
    faceLash: { value: new Color(FACE.lash) },
    faceLip: { value: new Color(FACE.lip) },
    faceInside: { value: new Color(FACE.inside) },
    faceTongue: { value: new Color(FACE.tongue) },
  };
}

const BASE_SKIN = new Color(FACE.skin);
const BASE_SKIN_LUMA = 0.2126 * BASE_SKIN.r + 0.7152 * BASE_SKIN.g + 0.0722 * BASE_SKIN.b;

function faceSkin(tint: Vector4 | undefined, out: Color): void {
  if (!tint || tint.w <= 0) out.copy(BASE_SKIN);
  else out.setRGB(tint.x, tint.y, tint.z).multiplyScalar(Math.min(BASE_SKIN_LUMA * tint.w, MAX_GAIN));
}

function recolor(material: MeshStandardMaterial, mask: Texture | null, tints: Vector4[], face: FaceUniforms): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, face, mask ? { regionMap: { value: mask }, regionTints: { value: tints } } : {});
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${FACE_VERTEX_HEAD}void main() {`)
      .replace('#include <begin_vertex>', FACE_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `${mask ? `uniform sampler2D regionMap;\nuniform vec4 regionTints[${tints.length}];\n` : ''}${FACE_FRAGMENT_HEAD}void main() {`,
      )
      .replace('#include <map_fragment>', (mask ? REGION_FRAGMENT : '#include <map_fragment>\n') + FACE_FRAGMENT)
      .replace('#include <normal_fragment_maps>', FACE_NORMAL);
  };
  material.customProgramCacheKey = () => (mask ? 'avatar-regions-face' : 'avatar-face');
  material.needsUpdate = true;
}

function showFace(face: FaceUniforms, look: FaceLook): void {
  face.faceLids.value.set(look.close, look.curve, look.slant, 0);
  face.faceLips.value.set(look.mouth, look.smile, look.open, look.width);
}

export interface EmoteFrame {
  id: EmoteId;
  time: number;
  length: number;
}

function measureLegs(humanoid: VRMHumanoid, apply: (pose: Pose) => void, refresh: () => void): Legs {
  apply({ bones: {}, lift: 0 });
  refresh();
  const at = (name: VRMHumanBoneName) => humanoid.getNormalizedBoneNode(name)?.getWorldPosition(new Vector3()) ?? null;
  const hip = at('leftUpperLeg');
  const knee = at('leftLowerLeg');
  const ankle = at('leftFoot');
  const toes = at('leftToes');
  const other = at('rightUpperLeg');
  apply(poseOf('idle', 0));
  refresh();
  if (!hip || !knee || !ankle) return DEFAULT_LEGS;
  return {
    hip: hip.y,
    thigh: hip.distanceTo(knee),
    shin: knee.distanceTo(ankle),
    ankle: ankle.y,
    toe: toes ? Math.hypot(toes.x - ankle.x, toes.z - ankle.z) : DEFAULT_LEGS.toe,
    width: other ? Math.abs(hip.x - other.x) : DEFAULT_LEGS.width,
  };
}

export type FeetOf = (pose: Pose, legs: Legs) => { body: number; feet: Feet } | null;

export interface Character {
  root: Object3D;
  vrm: AvatarRig;
  readonly legs: Legs;
  play(anim: PlayerAnim, time: number, dt: number | null, emote?: EmoteFrame | null, feet?: FeetOf): void;
  setWet(amount: number): void;
  setColors(colors: RegionColors): void;
  setFace(mood: Mood, talking: boolean): void;
  setShadow(on: boolean): void;
  resetFace(): void;
  info(): AvatarInfo;
  dispose(): void;
}

export interface CharacterOptions {
  shared?: boolean;
  faceStart?: number;
  texture?: number;
  cull?: number;
}

export async function createCharacter(look: Appearance, options: CharacterOptions = {}): Promise<Character> {
  const loaded = options.shared ? await sharedAvatar(look, options.texture) : await loadAvatar(look, options.texture);
  const { regions, mask, marks } = loaded;
  const vrm: AvatarRig = options.shared ? cloneRig(loaded.vrm) : loaded.vrm;
  const tints = emptyTints();
  if (regions) regionTints(regions, look.colors, tints);
  const skinRegion = (regions?.regions.indexOf('skin') ?? -1) + 1;
  const face = faceUniforms(marks ?? FACE.marks[look.body]);
  const rig = new FaceRig(options.faceStart);
  if (!marks) faceSkin(tints[skinRegion], face.faceSkin.value);
  const humanoid = vrm.humanoid;
  vrm.scene.updateMatrixWorld(true);
  const shoulder = humanoid.getRawBoneNode('leftUpperArm');
  const elbow = humanoid.getRawBoneNode('leftLowerArm');
  const apose = shoulder && elbow ? armDrop(shoulder.getWorldPosition(new Vector3()), elbow.getWorldPosition(new Vector3())) : 0;
  const rest = restPose(apose);
  const tinted: Tinted[] = [];
  let meshes = 0;
  let bones = 0;
  const seen = new Set<MeshStandardMaterial>();
  vrm.scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    meshes++;
    if (node instanceof SkinnedMesh) bones = Math.max(bones, node.skeleton.bones.length);
    node.castShadow = true;
    node.frustumCulled = false;
    if (meshes === 1) face.faceMatrix.value.copy(SPEC_AXES).multiply(vrm.scene.matrixWorld.clone().invert()).multiply(node.matrixWorld);
    if (options.shared)
      node.material = Array.isArray(node.material)
        ? node.material.map((m: MeshStandardMaterial) => m.clone())
        : (node.material as MeshStandardMaterial).clone();
    const list = (Array.isArray(node.material) ? node.material : [node.material]) as unknown[];
    for (const material of list)
      if (material instanceof MeshStandardMaterial && !seen.has(material)) {
        seen.add(material);
        recolor(material, mask, tints, face);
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
  if (options.cull !== undefined) {
    const pad = options.cull;
    vrm.scene.traverse((node) => {
      if (!(node instanceof SkinnedMesh)) return;
      node.computeBoundingSphere();
      node.boundingSphere.radius *= pad;
      node.frustumCulled = true;
    });
  }
  const box = new Box3().setFromObject(vrm.scene, true);
  const scale = (look.height ?? AVATAR.height[look.body]) / Math.max(0.01, box.max.y - box.min.y);
  body.scale.setScalar(scale);
  const ground = -box.min.y * scale;
  body.position.y = ground;
  root.updateMatrixWorld(true);
  const legs = measureLegs(humanoid, applyPose, () => {
    vrm.update(0);
    root.updateMatrixWorld(true);
  });
  const hips = humanoid.getNormalizedBoneNode('hips');
  const drop = hips ? Math.max(0, hips.getWorldPosition(new Vector3()).y - AVATAR.acts.sit.seat) : 0;

  let current: PlayerAnim | null = null;
  let acting: EmoteId | null = null;
  let from: Pose | null = null;
  let shown: Pose | null = null;
  let span: number = AVATAR.blend;
  let since = 0;
  const dry = new Color('#ffffff');
  const wet = new Color(WATER_FX.wetTint);
  const mix = new Color();
  return {
    root,
    vrm,
    legs,
    info() {
      root.updateMatrixWorld(true);
      const size = new Box3().setFromObject(vrm.scene, true);
      return {
        body: look.body,
        vrm: true,
        materials: tinted.length,
        regions: regions?.regions.length ?? 0,
        meshes,
        bones,
        height: (size.max.y - size.min.y) / root.scale.y,
        apose,
        anim: current,
        emote: acting,
        arm: shown?.bones.rightUpperArm?.[2] ?? 0,
        nod: shown?.bones.head?.[0] ?? 0,
        turn: shown?.bones.head?.[1] ?? 0,
        thigh: shown?.bones.leftUpperLeg?.[0] ?? 0,
        knee: shown?.bones.leftLowerLeg?.[0] ?? 0,
        seat: shown?.seat ?? 0,
        legs,
        face: { ...rig.state, ...rig.look() },
      };
    },
    setShadow(on) {
      vrm.scene.traverse((node) => {
        if (node instanceof Mesh) node.castShadow = on;
      });
    },
    dispose() {
      root.removeFromParent();
      if (options.shared) for (const t of tinted) t.material.dispose();
    },
    setWet(amount) {
      mix.copy(dry).lerp(wet, amount * WATER_FX.wetAmount);
      for (const t of tinted) t.material.color.copy(t.lit).multiply(mix);
    },
    setColors(colors) {
      if (regions) regionTints(regions, colors, tints);
      faceSkin(tints[skinRegion], face.faceSkin.value);
    },
    setFace(mood, talking) {
      rig.set(mood, talking);
    },
    resetFace() {
      rig.reset();
      showFace(face, rig.look());
    },
    play(anim, time, dt, emote, feet) {
      if (anim !== current) {
        from = dt === null ? null : shown;
        span = (shown?.seat ?? 0) > 0.5 ? AVATAR.acts.sit.rise : AVATAR.blend;
        current = anim;
        since = 0;
      } else since += dt ?? 0;
      acting = emote && anim === 'idle' ? emote.id : null;
      const base = poseOf(anim, time, legs);
      const target = emote && acting ? emotePose(base, emote.id, emote.time, emote.length) : base;
      const k = from ? smooth(since / span) : 1;
      if (k >= 1) from = null;
      shown = from ? blendPose(from, target, k) : target;
      const by = (shown.seat ?? 0) > 0 ? null : (feet?.(shown, legs) ?? null);
      const placed = by ? raiseFeet(shown, legs, by.body, by.feet) : shown;
      applyPose(placed);
      body.position.y = ground + placed.lift - (shown.seat ?? 0) * drop;
      body.position.x = shown.shift ?? 0;
      rig.advance(dt ?? 0);
      showFace(face, rig.look());
      vrm.update(dt ?? 0);
      if (dt === null) vrm.springBoneManager?.reset();
    },
  };
}
