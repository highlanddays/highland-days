import {
  DirectionalLight,
  DoubleSide,
  Frustum,
  InstancedMesh,
  LOD,
  Matrix4,
  Mesh,
  RGBAFormat,
  SkinnedMesh,
  Vector3,
  type BufferGeometry,
  type Material,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import type { GameRuntime } from '../core/runtime';
import type { Engine } from '../engine/engine';
import type { GraphicsRuntime } from '../render/setup';
import type { AudioRuntime } from '../systems/audio/runtime';
import { worldCurve } from '../render/curve';
import { createInitialState } from '../core/state';
import { APPEARANCE } from '../entities';
import type { WorldScene } from '../scenes';
import { SCENE } from '../scenes/keys';
import { bridgesOf, standHeight } from '../world/map/logic';
import { bridgeMesh } from '../world/water/bridge';
import { waterSurface } from '../world/water/logic';
import { FLOAT } from '../world/props/boat';
import { bounds } from '../world/props/assets';
import { placeKey } from '../world/travel/logic';
import { phaseOf } from '../render/lighting/logic';
import { surfaceSet, surfacesReady } from '../render/surfaces';
import { groundTextures } from '../render/ground';
import { loadGltf } from '../render/gltf';
import { downloadStats } from '../systems/download';
import { waterTime, waterViewMode } from '../render/water';
import { grassUniforms, isLeafMaterial, SWAY_ATTRIBUTE } from '../render/foliage';
import { profile } from '../render/look';
import type { PerfReporter } from '../debug/reporter';
import { uiClock } from '../ui/clock';
import { uiStore } from '../ui/uiState';
import type { Flower, Lily, Reed, Rock } from '../world/nature/decor';
import { PROP_FACTORIES } from '../world/props/registry';
import { textureMegabytes } from '../render/memory';
import type { WorldClock } from '../systems/time/runtime';
import { TIME } from '../config/balance';
import { LIGHTING } from '../config/lighting';
import type { TestApi } from './types';
import { swashField, swashTime, swashUniforms } from '../render/swash';
import { fieldDistance, surfAt, swashAt } from '../world/water/swash';

interface TestHookContext {
  engine: Engine;
  runtime: GameRuntime;
  world: WorldScene;
  worldClock: WorldClock;
  graphics: GraphicsRuntime;
  audio: AudioRuntime;
  reporter: PerfReporter;
}

const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });

const GPU_IDLE_LIMIT_MS = 90_000;

async function gpuIdle(gl: WebGL2RenderingContext): Promise<void> {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return;
  gl.flush();
  const start = performance.now();
  while (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - start < GPU_IDLE_LIMIT_MS)
    await new Promise((resolve) => setTimeout(resolve, 20));
  gl.deleteSync(sync);
}

function neonLevels(root: Object3D): number[] {
  const out = new Set<MeshStandardMaterial>();
  root.traverse((n) => {
    if (!(n instanceof Mesh)) return;
    for (const m of [n.material as Material | Material[]].flat()) if (m instanceof MeshStandardMaterial && m.name === 'neon') out.add(m);
  });
  return [...out].map((m) => m.emissiveIntensity);
}

function waitForTitle(): Promise<void> {
  return new Promise((resolve) => {
    if (uiStore.get().scene === SCENE.title) {
      resolve();
      return;
    }
    const off = uiStore.subscribe((state) => {
      if (state.scene !== SCENE.title) return;
      off();
      resolve();
    });
  });
}

function createTestApi({ engine, runtime, world, graphics, audio, worldClock, reporter }: TestHookContext): TestApi {
  return {
    async ready() {
      await waitForTitle();
      await nextFrame();
      await nextFrame();
    },
    getState: () => structuredClone(runtime.getState()),
    dispatch: (command) => runtime.dispatch(command),
    setSeed(seed) {
      const { meta } = runtime.getState();
      runtime.reset(createInitialState({ householdId: meta.householdId, createdAt: meta.createdAt, seed }));
    },
    emit: (event) => {
      runtime.bus.emit(event);
    },
    scene: () => uiStore.get().scene,
    view: () => ({ ...engine.view }),
    reveals: () => world.revealState(),
    renderStats: () => {
      engine.renderNow();
      return { ...engine.stats };
    },
    setWorldTime: (nowMs) => {
      worldClock.freeze(nowMs);
      world.followClock();
      return { ...runtime.getState().world.clock };
    },
    worldTimeAt: (day, hour, minute = 0) => TIME.epochMs + ((day - 1) * TIME.minutesPerDay + hour * 60 + minute) * TIME.msPerGameMinute,
    glow: () => ({ ...world.glowState(), hour: world.environment.hour, neon: neonLevels(world.world.scene) }),
    lamps: () => world.environment.lampState(),
    textureMemory: () => textureMegabytes(world.world.scene),
    frameTime: (frames) => {
      engine.renderNow();
      const start = performance.now();
      for (let i = 0; i < frames; i++) engine.renderNow();
      engine.renderer.getContext().finish();
      return (performance.now() - start) / Math.max(1, frames);
    },
    perf: () => engine.perf.read(),
    slicer: () => engine.slicer.stats(),
    resetSlicer: () => {
      engine.slicer.resetStats();
    },
    materialChurn: (frames) => {
      const versions = new Map<Material, number>();
      const collect = () => {
        const list: Material[] = [];
        world.world.scene.traverse((n) => {
          if (n instanceof Mesh) list.push(...[n.material as Material | Material[]].flat());
        });
        return list;
      };
      engine.renderNow();
      for (const m of collect()) versions.set(m, m.version);
      for (let i = 0; i < frames; i++) engine.renderNow();
      return collect()
        .filter((m) => versions.has(m) && versions.get(m) !== m.version)
        .map((m) => m.name || m.type);
    },
    passAudit: () => {
      engine.renderNow();
      const twoPass: string[] = [];
      const sharedDepth: string[] = [];
      world.world.scene.traverse((n) => {
        if (!(n instanceof Mesh)) return;
        const list = [n.material as Material | Material[]].flat();
        for (const m of list) if (m.transparent && m.side === DoubleSide && !m.forceSinglePass) twoPass.push(m.name || n.name);
        const special = n instanceof InstancedMesh || n instanceof SkinnedMesh;
        if (special && n.castShadow && !n.customDepthMaterial && list.length === 1 && list.every((m) => m.alphaTest === 0))
          sharedDepth.push(n.name);
      });
      return { twoPass, sharedDepth };
    },
    sceneCensus: () => {
      const count = (node: Object3D, force: boolean): { nodes: number; perFrame: number } => {
        const computes = force || node.matrixAutoUpdate;
        let nodes = 1;
        let perFrame = computes ? 1 : 0;
        for (const c of node.children) {
          const r = count(c, computes);
          nodes += r.nodes;
          perFrame += r.perFrame;
        }
        return { nodes, perFrame };
      };
      const scene = world.world.scene;
      return scene.children.map((c) => ({ name: c.name || c.type, ...count(c, scene.matrixAutoUpdate) }));
    },
    renderBreakdown: () => {
      const { scene, camera } = world.world;
      camera.updateMatrixWorld();
      const frustum = new Frustum().setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      const out: Record<string, { calls: number; triangles: number }> = {};
      scene.traverseVisible((node) => {
        if (!(node instanceof Mesh) || !node.layers.test(camera.layers) || (node.frustumCulled && !frustum.intersectsObject(node))) return;
        const key = sourceOf(node);
        const geometry = node.geometry as BufferGeometry;
        const groups = Array.isArray(node.material) ? Math.max(1, geometry.groups.length) : 1;
        const count = Math.min(geometry.index?.count ?? geometry.getAttribute('position').count, geometry.drawRange.count) / 3;
        const entry = (out[key] ??= { calls: 0, triangles: 0 });
        entry.calls += groups;
        entry.triangles += count * (node instanceof InstancedMesh ? node.count : 1);
      });
      scene.traverseVisible((light) => {
        if (!(light instanceof DirectionalLight) || !light.castShadow) return;
        const cam = light.shadow.camera;
        cam.updateMatrixWorld();
        const sf = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
        scene.traverseVisible((node) => {
          if (
            !(node instanceof Mesh) ||
            !node.castShadow ||
            !node.layers.test(cam.layers) ||
            (node.frustumCulled && !sf.intersectsObject(node))
          )
            return;
          const key = 'shadow:' + sourceOf(node);
          const geometry = node.geometry as BufferGeometry;
          const entry = (out[key] ??= { calls: 0, triangles: 0 });
          entry.calls += Array.isArray(node.material) ? Math.max(1, geometry.groups.length) : 1;
        });
      });
      return out;
    },
    grass() {
      let blocks = 0;
      world.world.scene.traverse((n) => {
        if (n.name === 'grass' || n.name.startsWith('grass:')) blocks++;
      });
      return { blocks, density: profile().grass, ...grassUniforms() };
    },
    async setFx(on) {
      engine.fx = on;
      await engine.whenFxReady();
      await nextFrame();
      await nextFrame();
    },
    async setHour(hour) {
      world.setHour(hour);
      await nextFrame();
    },
    graphics: () => ({
      ...graphics.settings,
      tier: graphics.tier,
      choice: graphics.settings.tier,
      bend: worldCurve.bend,
      fpsTarget: graphics.fps,
      bench: graphics.bench.result,
      benchRuns: graphics.bench.runs,
      relief: graphics.relief.level,
      reliefLevels: graphics.relief.levels,
    }),
    async setRelief(level) {
      graphics.forceRelief(level);
      await engine.whenFxReady();
      await nextFrame();
    },
    async setGraphics(change) {
      graphics.update({ ...graphics.settings, ...change });
      uiStore.set({ graphics: graphics.settings });
      await world.whenLookReady();
      await engine.whenFxReady();
      await nextFrame();
    },
    audio: () => ({ settings: structuredClone(audio.settings), ...audio.engine.stats() }),
    decor: () => {
      const scene = world.world.scene;
      const blocks = (scene.getObjectByName('flowers')?.children ?? []).filter((n): n is InstancedMesh => n instanceof InstancedMesh);
      const rocks = scene.getObjectByName('decor-rocks');
      const flowerItems = blocks.flatMap((b) => b.userData.items as Flower[]);
      const rockItems = rocks instanceof InstancedMesh ? (rocks.userData.items as Rock[]) : [];
      const reedBlocks = (scene.getObjectByName('reeds')?.children ?? []).filter((n): n is InstancedMesh => n instanceof InstancedMesh);
      const pads = scene.getObjectByName('lily-pads');
      const blooms = scene.getObjectByName('lily-flowers');
      return {
        flowers: flowerItems.map(({ x, y, z, color, height, manual }) => ({ x, y, z, color, height, manual })),
        blocks: blocks.length,
        drawn: blocks.reduce((n, b) => n + b.count, 0),
        flowerMaterial: (blocks[0]?.material as Material | undefined)?.name ?? null,
        flowerMap: (blocks[0]?.material as MeshStandardMaterial | undefined)?.map?.name ?? null,
        flowerCells: blocks[0]?.geometry.getAttribute('aCell').count ?? 0,
        flowerShadow: blocks.some((b) => b.castShadow),
        rocks: rockItems.map(({ x, y, z, size, foot, manual }) => ({ x, y, z, size, foot, manual })),
        rockMaterial: rocks instanceof InstancedMesh ? (rocks.material as Material).name : null,
        rockShadow: rocks instanceof InstancedMesh && rocks.castShadow,
        reeds: reedBlocks.flatMap((b) => b.userData.items as Reed[]).map(({ x, y, z, height, manual }) => ({ x, y, z, height, manual })),
        reedMaterial: (reedBlocks[0]?.material as Material | undefined)?.name ?? null,
        reedsDrawn: reedBlocks.reduce((n, b) => n + b.count, 0),
        lilies: (pads instanceof InstancedMesh ? (pads.userData.items as Lily[]) : []).map(({ x, y, z, size, bloom, manual }) => ({
          x,
          y,
          z,
          size,
          bloom,
          manual,
        })),
        blooms: blooms instanceof InstancedMesh ? blooms.count : 0,
        lilyMaterial: pads instanceof InstancedMesh ? (pads.material as Material).name : null,
      };
    },
    beds: () => {
      const node = world.world.scene.getObjectByName('field-beds');
      if (!(node instanceof Mesh)) return null;
      const geometry = node.geometry as BufferGeometry;
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      return {
        material: (node.material as Material).name,
        triangles: (geometry.index?.count ?? 0) / 3,
        bounds: box ? { x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z, top: box.max.y } : null,
        receiveShadow: node.receiveShadow,
      };
    },
    downloads: () => ({ ...downloadStats }),
    surfaces: () => {
      const pbr = new Set<string>();
      world.world.scene.traverse((n) => {
        if (!(n instanceof Mesh)) return;
        for (const m of [n.material as MeshStandardMaterial | MeshStandardMaterial[]].flat()) {
          if (!m.normalMap) continue;
          for (const id of (m.userData.from as string[] | undefined) ?? [m.uuid]) pbr.add(id);
        }
      });
      return { ready: surfacesReady(), pbr: pbr.size };
    },
    textures: async () => {
      const ground = await groundTextures();
      const gl = engine.renderer.extensions;
      const gpu = [
        'WEBGL_compressed_texture_astc',
        'EXT_texture_compression_bptc',
        'WEBGL_compressed_texture_s3tc',
        'WEBGL_compressed_texture_etc',
      ].some((e) => gl.has(e));
      const plank = surfaceSet('planks');
      return {
        ground: {
          size: ground.albedo.image.width,
          layers: ground.albedo.image.depth,
          levels: ground.albedo.mipmaps.length,
          compressed: (ground.albedo.format as number) !== RGBAFormat,
        },
        surfaces: {
          ready: surfacesReady(),
          size: (plank?.map.image as { width?: number } | undefined)?.width ?? 0,
          compressed: plank ? (plank.map.format as number) !== RGBAFormat : false,
        },
        gpu,
        files: [ground.albedo.name, ground.normal.name, ground.orm.name],
      };
    },
    models: async () => {
      const files = [
        ...new Set(
          __ASSET_MANIFEST__
            .map(([path]) => path)
            .filter((path) => path.startsWith('models/') && path.endsWith('.glb'))
            .map((path) => path.slice('models/'.length).replace(/(-\d+)?\.glb$/, '')),
        ),
      ];
      const failed: string[] = [];
      let meshes = 0;
      let animations = 0;
      for (const file of files)
        try {
          const gltf = await loadGltf(file);
          gltf.scene.traverse((node) => {
            if (node instanceof Mesh) meshes++;
          });
          animations += gltf.animations.length;
        } catch (error) {
          failed.push(`${file}: ${String(error)}`);
        }
      return { files: files.length, meshes, animations, failed };
    },
    waterSurface: (x?: number, z?: number) => {
      const waters: Mesh[] = [];
      world.world.scene.traverse((n) => {
        if (n.name === 'water' && n instanceof Mesh) waters.push(n as Mesh);
      });
      const gap = (m: Mesh): number => {
        const p = m.geometry.getAttribute('position');
        let best = Infinity;
        for (let i = 0; x !== undefined && z !== undefined && i < p.count; i++)
          best = Math.min(best, Math.hypot(p.getX(i) - x, p.getZ(i) - z));
        return best;
      };
      const mesh = waters.reduce<Mesh | null>((pick, m) => (pick === null || gap(m) < gap(pick) ? m : pick), null);
      const material = mesh?.material as { name?: string; normalMap?: unknown; roughness?: number } | undefined;
      const geometry = mesh?.geometry;
      const flow = geometry?.getAttribute('aFlow');
      const position = geometry?.getAttribute('position');
      const depth = geometry?.getAttribute('aDepth');
      let flowing = 0;
      let nearest = { d: Infinity, x: 0, z: 0, depth: 0 };
      for (let i = 0; flow && position && i < flow.count; i++) {
        const fx = flow.getX(i);
        const fz = flow.getY(i);
        if (Math.hypot(fx, fz) > 1e-6) flowing++;
        if (x === undefined || z === undefined) continue;
        const d = Math.hypot(position.getX(i) - x, position.getZ(i) - z);
        if (d < nearest.d) nearest = { d, x: fx, z: fz, depth: depth?.getX(i) ?? 0 };
      }
      return {
        material: material?.name ?? null,
        normalMap: Boolean(material?.normalMap),
        roughness: material?.roughness ?? 1,
        vertices: flow?.count ?? 0,
        flowing,
        time: waterTime(),
        flow: { x: nearest.x, z: nearest.z },
        depth: depth ? nearest.depth : null,
        spacing: nearest.d,
      };
    },
    trees: () => {
      let props = 0;
      let swaying = 0;
      let leaves = 0;
      let colored = 0;
      const programs = new Set<string>();
      const lod: (number | undefined)[] = [];
      const kinds: Record<string, number> = {};
      const carts = { total: 0, bodies: 0, menus: 0 };
      const street: Record<string, number> = {};
      const tanks = { total: 0, models: 0 };
      world.world.scene.traverse((node) => {
        if (node.name === 'gerobak') carts.total++;
        if (node.name === 'toren') {
          tanks.total++;
          if (node.children.length > 0) tanks.models++;
        }
        if (node instanceof Mesh && !Array.isArray(node.material)) {
          const name = (node.material as Material).name;
          if (name === 'gerobak_mat') carts.bodies++;
          if (name === 'kaca-gerobak') carts.menus++;
          const kind: unknown = (node.material as Material).userData.streetModel;
          if (typeof kind === 'string') street[kind] = (street[kind] ?? 0) + 1;
        }
        if (node.name === 'prop:tree' || node.name === 'prop:bush') props++;
        if (node.name.startsWith('prop:')) kinds[node.name.slice(5)] = (kinds[node.name.slice(5)] ?? 0) + 1;
        if (node instanceof LOD) lod[node.getCurrentLevel()] = (lod[node.getCurrentLevel()] ?? 0) + 1;
        if (!(node instanceof Mesh)) return;
        const geometry = node.geometry as BufferGeometry;
        if (!geometry.hasAttribute(SWAY_ATTRIBUTE)) return;
        swaying++;
        if (geometry.hasAttribute('color')) colored++;
        const material = node.material as Material;
        if (isLeafMaterial(material)) leaves++;
        if (Object.hasOwn(material, 'customProgramCacheKey')) programs.add(material.customProgramCacheKey());
      });
      return {
        props,
        swaying,
        programs: [...programs].sort(),
        leaves,
        colored,
        lod: Array.from(lod, (n) => n ?? 0),
        kinds,
        carts,
        street,
        tanks,
      };
    },
    showGrass(on) {
      for (const name of ['grass', 'decor']) {
        const node = world.world.scene.getObjectByName(name);
        if (node) node.visible = on;
      }
    },
    terrain: () => {
      const node = world.world.scene.getObjectByName('terrain');
      const material = node && 'material' in node ? (node.material as { name?: string; userData?: Record<string, unknown> }) : null;
      let meshes = 0;
      let triangles = 0;
      world.world.scene.traverse((n) => {
        if (!(n instanceof Mesh) || (n.material as Material).name !== 'ground' || n.name === 'field-beds') return;
        meshes++;
        triangles += ((n.geometry as BufferGeometry).index?.count ?? 0) / 3;
      });
      const skirt = world.world.scene.getObjectByName('terrain-skirt');
      return {
        material: material?.name ?? null,
        layers: Number(material?.userData?.layers ?? 0),
        climb: world.climbNow(),
        meshes,
        triangles,
        skirt: skirt instanceof Mesh ? (skirt.material as Material).name : null,
      };
    },
    lighting: () => {
      const light = world.environment.light;
      return {
        hour: world.environment.hour,
        phase: phaseOf(world.environment.hour),
        fx: engine.fx,
        passes: engine.passes(),
        waterView: waterViewMode(),
        sunIntensity: light.sunIntensity,
        sun: light.sun,
        fog: light.fog,
        exposure: light.exposure,
        shadowRadius: world.environment.sun.shadow.radius,
        shadowMap: world.environment.sun.castShadow ? world.environment.sun.shadow.mapSize.x : 0,
        grass: profile().grassFar,
        sky: world.world.scene.getObjectByName('sky')?.visible === true,
        fogShown: world.world.scene.fog?.color.getHex() ?? null,
        fogRaw: world.environment.grade.backdrop?.fog.raw.getHex() ?? null,
        env: world.environment.envKind,
        envIntensity: world.world.scene.environmentIntensity,
        daylight: world.environment.daylight,
      };
    },
    async enterArea(id, spawn) {
      world.goto(id, spawn);
      await engine.start(SCENE.world);
      const cold = coldMeshes(engine, world.world.scene);
      await nextFrame();
      const area = world.area;
      if (area?.id !== id) return null;
      const props: Record<string, number> = {};
      world.world.scene.traverse((node) => {
        if (node.name.startsWith('prop:')) props[node.name.slice(5)] = (props[node.name.slice(5)] ?? 0) + 1;
      });
      return { id, width: area.width, height: area.height, props, cold };
    },
    async playerLook(look) {
      await world.setLook(typeof look === 'string' ? APPEARANCE[look] : look);
    },
    avatar: () => world.avatar(),
    playerFace(face) {
      world.forceFace(face);
    },
    playerScreen: () => world.playerScreen(),
    npcs: () => world.npcInfo(),
    npcFace(id, face) {
      world.npcFace(id, face);
      engine.renderNow();
    },
    portrait(distance, npc) {
      world.portrait(distance, npc);
      engine.renderNow();
    },
    placePlayer(x, y, facing) {
      world.place(x, y, facing);
    },
    actions: () => engine.input.down(),
    clock: () => engine.elapsed,
    frames: () => engine.frames,
    pacing: () => engine.pacing,
    shutdown: () => {
      engine.shutdown();
    },
    manualTime: (on) => {
      engine.setManual(on);
      uiClock.follow(on ? () => engine.elapsed * 1000 : null);
    },
    advance: (seconds) => {
      const time = engine.advance(seconds);
      uiClock.flush();
      return time;
    },
    occluding: () => world.occlusion.occluding(),
    water: () => world.waterState(),
    bridges: () =>
      world.area ? bridgesOf(world.area).map(({ cx, cy, angle, length, width, style }) => ({ cx, cy, angle, length, width, style })) : [],
    drops: () => world.dropInfo(),
    camera: () => world.cameraState(),
    prompt: () => uiStore.get().prompt,
    dialog: () => world.dialog.snapshot(),
    travel: () => world.travelState(),
    stream: () => world.streamState(),
    sight: () => world.viewState(),
    showcase: () => world.showcaseState(),
    travelCard(area) {
      uiStore.set({ fade: area !== null, place: area === null ? null : placeKey(area) });
    },
    ground: (x, y) => (world.area ? standHeight(world.area, x, y) : null),
    materials() {
      const names = new Set<string>();
      world.world.scene.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        for (const m of [node.material as Material | Material[]].flat()) {
          if (m.name) names.add(m.name);
          for (const n of (m.userData.sources as string[] | undefined) ?? []) names.add(n);
        }
      });
      return [...names].sort();
    },
    propTriangles(model, props = {}) {
      let triangles = 0;
      PROP_FACTORIES[model](props, 0.5).traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const geometry = node.geometry as BufferGeometry;
        triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      });
      return triangles;
    },
    bridgeParts(style) {
      const b = world.area ? bridgesOf(world.area).find((x) => x.style === style) : undefined;
      if (!b) return null;
      const root = bridgeMesh(b);
      const count = (shadow: boolean) => {
        let meshes = 0;
        let triangles = 0;
        let shadowless = 0;
        const materials = new Set<string>();
        root.traverse((node) => {
          if (!(node instanceof Mesh) || (node.userData.shadowOnly === true) !== shadow) return;
          meshes++;
          if (!node.castShadow) shadowless++;
          const geometry = node.geometry as BufferGeometry;
          triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
          materials.add((node.material as Material).name);
        });
        return { meshes, triangles, shadowless, materials: [...materials] };
      };
      const shown = count(false);
      const shadow = count(true);
      root.traverse((node) => {
        if (node instanceof Mesh) (node.geometry as BufferGeometry).dispose();
      });
      return { length: b.length, ...shown, shadow: shadow.meshes > 0 ? shadow : null };
    },
    boats() {
      const out: ReturnType<TestApi['boats']> = [];
      const area = world.area;
      if (!area) return out;
      world.world.scene.traverse((node) => {
        if (node.name !== FLOAT) return;
        const p = node.getWorldPosition(new Vector3());
        const size = bounds(node).getSize(new Vector3());
        out.push({
          style: String(node.userData.style),
          x: p.x,
          z: p.z,
          y: p.y,
          water: waterSurface(area, p.x, p.z),
          roll: node.rotation.x,
          pitch: node.rotation.z,
          length: Math.max(size.x, size.z),
          height: size.y,
          dynamic: node.userData.dynamic === true,
        });
      });
      return out;
    },
    setSwash(on) {
      swashUniforms.swashOn.value = on && swashField() ? 1 : 0;
    },
    swash(x, z) {
      const field = swashField();
      if (!field) return null;
      const distance = fieldDistance(field, x, z);
      const time = swashTime();
      return {
        field: { x0: field.x0, z0: field.z0, cols: field.cols, rows: field.rows },
        time,
        distance,
        ...swashAt(time, x, z, Math.max(0, distance)),
        surf: distance < 0 ? surfAt(time, x, z, -distance) : null,
      };
    },
    stalls() {
      const out: ReturnType<TestApi['stalls']> = [];
      const where = (n: Object3D) => {
        const q = n.getWorldPosition(new Vector3());
        return { x: q.x, y: q.y, z: q.z };
      };
      world.world.scene.traverse((node) => {
        if (node.name !== 'prop:fisher_stall') return;
        const boxes: Object3D[] = [];
        node.traverse((n) => {
          if (n.name.startsWith('kotak-ikan-')) boxes.push(n);
        });
        const sign = node.getObjectByName('papan-toko-painted');
        const buoy = node.getObjectByName('pelampung');
        out.push({
          ...where(node),
          angle: node.rotation.y,
          goods: { boxes: 0, fish: 0, gear: 0, buoys: 0, ...(node.userData.goods as object) },
          sign: sign ? where(sign) : null,
          buoy: buoy ? where(buoy) : null,
          boxes: boxes.map(where),
        });
      });
      return out;
    },
    props(model) {
      const out: { x: number; y: number; z: number }[] = [];
      world.world.scene.traverse((node) => {
        if (node.name !== `prop:${model}`) return;
        const p = node.getWorldPosition(new Vector3());
        out.push({ x: p.x, y: p.y, z: p.z });
      });
      return out;
    },
    debug: () => ({ overlay: world.debugState(), info: uiStore.get().debug }),
    interactions: () => [...world.interactions()],
    setCamera(change) {
      world.setCamera(change);
    },
    setHeld(kind) {
      world.setHeld(kind);
    },
    grid: () => world.gridState(),
    player: () => (world.player && world.area ? { ...world.player, area: world.area.id } : null),
    playerShown: () => world.shown,
    playerYaw: () => world.bodyYaw,
    perfReport: () => reporter.preview(),
    perfFeed: (frames, gapMs) => {
      for (let i = 0; i < frames; i++) engine.perf.session.add(gapMs, null);
    },
    sendPerfReport: (url) => {
      reporter.target = { url, key: 'kunci-tes' };
      return { row: reporter.flush(), sent: reporter.sent };
    },
    move: () => engine.input.move(),
    settle: () => world.settleStream(),
    async freeze(on, poseTime = 0) {
      if (on) {
        await world.settleStream();
        world.resetPose(poseTime);
        engine.freezeAt(0);
      } else engine.wake();
      uiClock.hold(on);
      document.documentElement.toggleAttribute('data-frozen', on);
      if (on) await gpuIdle(engine.renderer.getContext() as WebGL2RenderingContext);
    },
  };
}

const QUERIES = new Set<keyof TestApi>([
  'getState',
  'scene',
  'view',
  'actions',
  'clock',
  'occluding',
  'travel',
  'ground',
  'renderStats',
  'reveals',
  'renderBreakdown',
  'sceneCensus',
  'textureMemory',
  'glow',
  'setWorldTime',
  'worldTimeAt',
  'frameTime',
  'perf',
  'slicer',
  'materialChurn',
  'passAudit',
  'frames',
  'grass',
  'graphics',
  'audio',
  'waterSurface',
  'terrain',
  'trees',
  'beds',
  'decor',
  'surfaces',
  'downloads',
  'lighting',
  'debug',
  'dialog',
  'prompt',
  'interactions',
  'grid',
  'camera',
  'water',
  'drops',
  'player',
  'playerShown',
  'playerYaw',
  'playerScreen',
  'npcs',
  'perfReport',
  'move',
  'advance',
]);

function redrawing(api: TestApi, invalidate: () => void): TestApi {
  const wrap =
    (fn: (...args: unknown[]) => unknown) =>
    (...args: unknown[]) => {
      invalidate();
      const out = fn(...args);
      if (out instanceof Promise) void out.then(invalidate, invalidate);
      return out;
    };
  return Object.fromEntries(
    Object.entries(api).map(([key, value]) => [
      key,
      typeof value === 'function' && !QUERIES.has(key as keyof TestApi) ? wrap(value as (...args: unknown[]) => unknown) : value,
    ]),
  ) as unknown as TestApi;
}

function coldMeshes(engine: Engine, root: Object3D): string[] {
  const cold = new Set<string>();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const list: Material[] = Array.isArray(node.material) ? (node.material as Material[]) : [node.material as Material];
    for (const material of list) {
      const state = engine.renderer.properties.get(material) as { currentProgram?: unknown };
      if (!state.currentProgram) cold.add(sourceOf(node));
    }
  });
  return [...cold].sort();
}

const sourceOf = (node: Object3D): string => {
  let named: Object3D | null = node;
  while (named && !named.name) named = named.parent;
  const own = (named?.name ?? '?').replace(/:-?[0-9]+:-?[0-9]+$/, ':cell');
  if (own !== 'merged') return own;
  let owner = named?.parent ?? null;
  while (owner && (!owner.name || owner.name === 'merged')) owner = owner.parent;
  return `merged@${(owner?.name ?? '?').replace(/:-?[0-9]+:-?[0-9]+$/, ':cell')}`;
};

export function installTestHook(context: TestHookContext): void {
  context.worldClock.freeze(TIME.epochMs + LIGHTING.defaultHour * 60 * TIME.msPerGameMinute);
  window.__BB__ = redrawing(createTestApi(context), () => {
    context.engine.invalidate();
  });
}
