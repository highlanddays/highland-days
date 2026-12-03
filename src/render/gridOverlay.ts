import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Vector2,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { GRID_OVERLAY } from '../config/world';
import type { Direction } from '../entities/player/logic';
import { groundTile, targetTile, usable, type HeldKind, type Tile } from '../world/grid/logic';
import { bedTop } from '../world/map/bed';
import { elevation, type AreaData } from '../world/map/logic';

const VERTEX_HEAD = 'attribute float gMask;\nvarying vec2 vGrid;\nvarying float vMask;\n';
const VERTEX_BODY = '#include <begin_vertex>\nvGrid = (modelMatrix * vec4(transformed, 1.0)).xz;\nvMask = gMask;';
const FRAGMENT_HEAD = `uniform vec2 gCenter;
uniform vec4 gTarget;
uniform vec4 gLook;
uniform vec3 gLineColor;
uniform vec3 gOk;
uniform vec3 gBad;
varying vec2 vGrid;
varying float vMask;
`;
const FRAGMENT_BODY = `
vec2 gCell = fract(vGrid);
vec2 gEdge = min(gCell, 1.0 - gCell) / max(fwidth(vGrid), vec2(1e-4));
float gNear = min(gEdge.x, gEdge.y);
float gLine = 1.0 - smoothstep(gLook.x * 0.5, gLook.x * 0.5 + 1.0, gNear);
float gFade = (1.0 - smoothstep(gLook.w * 0.45, gLook.w, length(vGrid - gCenter))) * vMask;
vec3 gColor = gLineColor;
float gAlpha = gLine * gLook.y * gFade;
if (gTarget.w > 0.5 && all(equal(floor(vGrid), gTarget.xy))) {
  vec3 gTint = mix(gBad, gOk, gTarget.z);
  float gRim = 1.0 - smoothstep(gLook.x, gLook.x + 1.0, gNear);
  gColor = mix(gTint, vec3(1.0), gRim * 0.45);
  gAlpha = max(gLook.z, gRim * 0.95) * max(vMask, 0.6);
}
gl_FragColor = vec4(gColor, gAlpha * opacity);
`;

export interface GridState {
  visible: boolean;
  mode: HeldKind | null;
  target: Tile | null;
  valid: boolean;
  center: Tile | null;
}

export class GridOverlay {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly uniforms = {
    gCenter: { value: new Vector2() },
    gTarget: { value: new Vector4() },
    gLook: { value: new Vector4(GRID_OVERLAY.line, GRID_OVERLAY.opacity, GRID_OVERLAY.fill, GRID_OVERLAY.radius) },
    gLineColor: { value: new Color(GRID_OVERLAY.colors.line) },
    gOk: { value: new Color(GRID_OVERLAY.colors.ok) },
    gBad: { value: new Color(GRID_OVERLAY.colors.bad) },
  };
  private area: AreaData | null = null;
  private center: Tile | null = null;
  private status: GridState = { visible: false, mode: null, target: null, valid: false, center: null };
  private readonly side = Math.round((GRID_OVERLAY.radius * 2) / GRID_OVERLAY.cell) + 1;

  constructor() {
    const material = new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    material.name = 'grid-overlay';
    const uniforms = this.uniforms;
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', VERTEX_BODY);
      shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader.replace('#include <opaque_fragment>', FRAGMENT_BODY);
    };
    material.customProgramCacheKey = () => 'grid-overlay';
    const n = this.side;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * n * 3), 3));
    geometry.setAttribute('gMask', new Float32BufferAttribute(new Float32Array(n * n), 1));
    const index: number[] = [];
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i;
        const b = (j + 1) * n + i;
        const c = (j + 1) * n + i + 1;
        const d = j * n + i + 1;
        index.push(a, b, c, a, c, d);
      }
    geometry.setIndex(index);
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'grid-overlay';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  reset(): void {
    this.area = null;
    this.center = null;
    this.mesh.visible = false;
    this.status = { visible: false, mode: null, target: null, valid: false, center: null };
  }

  update(area: AreaData, player: { x: number; y: number; facing: Direction }, held: HeldKind | null): void {
    if (!held) {
      this.mesh.visible = false;
      this.status = { visible: false, mode: null, target: null, valid: false, center: null };
      return;
    }
    const center = { x: Math.floor(player.x), y: Math.floor(player.y) };
    if (area !== this.area || center.x !== this.center?.x || center.y !== this.center.y) this.drape(area, center);
    const target = targetTile(player.x, player.y, player.facing);
    const valid = usable(area, target, held);
    this.uniforms.gCenter.value.set(player.x, player.y);
    this.uniforms.gTarget.value.set(target.x, target.y, valid ? 1 : 0, groundTile(area, target) ? 1 : 0);
    this.mesh.visible = true;
    this.status = { visible: true, mode: held, target, valid, center };
  }

  state(): GridState {
    return { ...this.status };
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  private drape(area: AreaData, center: Tile): void {
    this.area = area;
    this.center = center;
    const n = this.side;
    const { cell, radius, lift } = GRID_OVERLAY;
    const x0 = center.x + 0.5 - radius;
    const z0 = center.y + 0.5 - radius;
    const position = this.mesh.geometry.getAttribute('position');
    const mask = this.mesh.geometry.getAttribute('gMask');
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = x0 + i * cell;
        const z = z0 + j * cell;
        const k = j * n + i;
        position.setXYZ(k, x, elevation(area, x, z) + bedTop(area, x, z) + lift, z);
        mask.setX(k, groundTile(area, { x: Math.floor(x), y: Math.floor(z) }) ? 1 : 0);
      }
    position.needsUpdate = true;
    mask.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }
}
