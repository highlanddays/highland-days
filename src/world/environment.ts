import {
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LIGHTING, SKY } from '../config/lighting';
import { SHADOW, WATER } from '../config/world';
import { agx, beforeAgx, type Rgb } from '../render/lighting/agx';
import { horizonRadiance, smoothstep, solarElevation, sunDirection } from '../render/lighting/atmosphere';
import { lightingAt, snapToTexel, sunOffset, withAtmosphere, type LightState } from '../render/lighting/logic';
import { profile } from '../render/look';
import { PhysicalSky } from '../render/sky';
import { LampLights, type LampHead } from '../render/lamps';
import { setWaterSky } from '../render/water';
import { SHADOW_LAYER } from '../render/merge';

export interface Grade {
  exposure: number;
  saturation: number;
  contrast: number;
  tint: Color;
  lift: Color;
  vignette: number;
  bloom: number;
  backdrop?: Backdrop;
}

export interface ToneDual {
  raw: Color;
  toned: Color;
}

export interface Backdrop {
  fog: ToneDual;
  background: ToneDual;
}

export interface Atmosphere {
  sky?: string;
  fog?: string;
  near: number;
  far: number;
  indoor?: { background: string; fog: string };
}

export type EnvKind = 'sky' | 'room' | null;

function toned(out: Color, color: number | string, exposure: number): Color {
  out.set(color);
  const [r, g, b] = beforeAgx([out.r, out.g, out.b], exposure);
  return out.setRGB(r, g, b);
}

const rgb = (c: Color): Rgb => [c.r, c.g, c.b];

export class Environment {
  readonly sun: DirectionalLight;
  private readonly shadows: boolean;
  readonly grade: Grade = {
    exposure: 1,
    saturation: 1,
    contrast: 1,
    tint: new Color(1, 1, 1),
    lift: new Color(0, 0, 0),
    vignette: 0,
    bloom: 0,
    backdrop: {
      fog: { raw: new Color(), toned: new Color() },
      background: { raw: new Color(), toned: new Color() },
    },
  };
  private readonly ambient: HemisphereLight;
  private readonly lamps: LampLights;
  private readonly sky = new PhysicalSky(SKY.radius);
  private readonly fog: Fog;
  private readonly waterSky = new Color();
  private readonly scene: Scene;
  private readonly probe = new Scene();
  private readonly ground = new Mesh(new CircleGeometry(SKY.radius, 24), new MeshBasicMaterial());
  private readonly look = { sun: [0, 1, 0] as Rgb, day: 1, nightTop: new Color(), nightHorizon: new Color() };
  private readonly paletteFog = new Color();
  private readonly physicalFog = new Color();
  private pmrem: PMREMGenerator | null = null;
  private skyMap: WebGLRenderTarget | null = null;
  private roomMap: WebGLRenderTarget | null = null;
  private wantedKey = '';
  private builtKey = '';
  private focus = { x: 0, y: 0, z: 0 };
  private offset = sunOffset({ elevation: 60, azimuth: 150 }, LIGHTING.sunDistance);
  private atmosphere: Atmosphere;
  private hourValue: number = LIGHTING.defaultHour;
  private glowValue = 0;
  private state: LightState;

  constructor(scene: Scene, atmosphere: Atmosphere, shadows = false) {
    this.scene = scene;
    this.atmosphere = atmosphere;
    this.sun = new DirectionalLight(0xffffff, 1);
    this.lamps = new LampLights(scene, [WATER.view.layer]);
    this.lamps.setCount(profile().lamps);
    this.shadows = shadows;
    if (shadows) {
      this.sun.castShadow = true;
      this.applyProfile();
      this.sun.shadow.bias = SHADOW.bias;
      this.sun.shadow.normalBias = SHADOW.normalBias;
      const cam = this.sun.shadow.camera;
      cam.left = cam.bottom = -SHADOW.extent;
      cam.right = cam.top = SHADOW.extent;
      cam.near = 1;
      cam.far = 60;
      cam.layers.enable(SHADOW_LAYER);
    }
    this.ambient = new HemisphereLight(0xffffff, 0x000000, 1);
    this.fog = new Fog(0xffffff, atmosphere.near, atmosphere.far);
    scene.fog = this.fog;
    this.sun.layers.enable(WATER.view.layer);
    this.ambient.layers.enable(WATER.view.layer);
    scene.add(this.ambient, this.sun, this.sun.target, this.sky.mesh);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.5;
    this.probe.background = new Color(0);
    this.probe.add(this.sky.probe, this.ground);
    this.state = lightingAt(this.hourValue, LIGHTING.keys);
    this.apply();
  }

  applyProfile(): void {
    this.lamps.setCount(profile().lamps);
    if (!this.shadows) return;
    const { shadowMap, shadowRadius } = profile();
    this.sun.castShadow = shadowMap > 0;
    if (shadowMap <= 0) return;
    const { shadow } = this.sun;
    if (shadow.mapSize.x !== shadowMap) {
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(shadowMap, shadowMap);
    }
    shadow.radius = shadowRadius;
  }

  get hour(): number {
    return this.hourValue;
  }

  get light(): LightState {
    return this.state;
  }

  get daylight(): number {
    return this.look.day;
  }

  get nightGlow(): number {
    return this.glowValue;
  }

  setLampHeads(heads: readonly LampHead[]): void {
    this.lamps.setHeads(heads);
  }

  updateLamps(focus: { x: number; z: number } | null): void {
    this.lamps.update(focus, this.glowValue);
  }

  lampState(): { lights: number; lit: number; heads: number; active: boolean } {
    return this.lamps.state();
  }

  get envKind(): EnvKind {
    const map = this.scene.environment;
    if (!map) return null;
    return map === this.roomMap?.texture ? 'room' : 'sky';
  }

  setHour(hour: number): void {
    this.hourValue = hour;
    this.apply();
  }

  setAtmosphere(atmosphere: Atmosphere): void {
    this.atmosphere = atmosphere;
    this.apply();
  }

  aim(x: number, y: number, z: number): void {
    this.focus = { x, y, z };
    const step = (2 * SHADOW.extent) / Math.max(1, this.sun.shadow.mapSize.width);
    const p = this.sun.castShadow ? snapToTexel(this.focus, this.offset, step) : this.focus;
    this.sun.position.set(p.x + this.offset.x, p.y + this.offset.y, p.z + this.offset.z);
    this.sun.target.position.set(p.x, p.y, p.z);
  }

  prepare(renderer: WebGLRenderer, time: number): void {
    this.sky.setTime(time);
    if (this.wantedKey === this.builtKey) return;
    this.builtKey = this.wantedKey;
    this.pmrem ??= new PMREMGenerator(renderer);
    if (this.atmosphere.indoor) {
      if (!this.roomMap) {
        const room = new RoomEnvironment();
        this.roomMap = this.pmrem.fromScene(room, SKY.env.roomBlur);
        room.dispose();
      }
      this.scene.environment = this.roomMap.texture;
      this.scene.environmentIntensity = SKY.env.indoor;
      return;
    }
    const next = this.pmrem.fromScene(this.probe, 0, 0.1, SKY.radius * 2, { size: SKY.env.size });
    this.skyMap?.dispose();
    this.skyMap = next;
    this.scene.environment = next.texture;
    this.scene.environmentIntensity = SKY.env.intensity;
  }

  dispose(): void {
    this.sky.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.skyMap?.dispose();
    this.roomMap?.dispose();
    this.pmrem?.dispose();
  }

  private apply(): void {
    const { indoor } = this.atmosphere;
    const base = lightingAt(indoor ? LIGHTING.indoorHour : this.hourValue, LIGHTING.keys);
    const light = withAtmosphere(base, this.atmosphere, LIGHTING.areaBlend);
    this.state = light;
    this.offset = sunOffset(light, LIGHTING.sunDistance);
    this.sun.color.setHex(light.sun);
    this.sun.intensity = light.sunIntensity;
    this.ambient.color.setHex(light.ambientSky);
    this.ambient.groundColor.setHex(light.ambientGround);
    this.ambient.intensity = light.ambient * SKY.env.hemisphere;
    this.fog.near = this.atmosphere.near;
    this.fog.far = this.atmosphere.far;
    const exposure = light.exposure;
    const elevation = solarElevation(light.hour, SKY.path);
    const sun = sunDirection(elevation, light.azimuth);
    const look = this.look;
    look.sun = sun;
    look.day = indoor ? 0 : smoothstep(SKY.blend.from, SKY.blend.to, elevation);
    this.glowValue = indoor ? 0 : 1 - smoothstep(SKY.blend.from, SKY.blend.to, elevation);
    toned(look.nightTop, light.skyTop, exposure);
    toned(look.nightHorizon, light.skyHorizon, exposure);
    this.sky.apply(look);
    this.sky.mesh.visible = !indoor;
    this.ground.material.color.setHex(light.ambientGround).multiplyScalar(SKY.env.ground * light.ambient);
    const backdrop = this.grade.backdrop;
    if (backdrop) {
      if (indoor) {
        backdrop.fog.raw.set(indoor.fog);
        toned(backdrop.fog.toned, indoor.fog, exposure);
        backdrop.background.raw.set(indoor.background);
        toned(backdrop.background.toned, indoor.background, exposure);
      } else {
        const physical = horizonRadiance(sun, SKY, SKY.fog.samples);
        toned(this.paletteFog, light.fog, exposure);
        const k = look.day * SKY.fog.physical;
        const fog = backdrop.fog.toned;
        fog.setRGB(...rgb(this.paletteFog)).lerp(this.physicalFog.setRGB(...physical).multiplyScalar(SKY.gain), k);
        backdrop.fog.raw.setRGB(...agx(rgb(fog), exposure));
        backdrop.background.toned.copy(fog);
        backdrop.background.raw.copy(backdrop.fog.raw);
      }
      this.fog.color.copy(backdrop.fog.raw);
      this.scene.background = backdrop.background.raw.clone();
    }
    setWaterSky(this.waterSky.setHex(light.skyHorizon));
    this.wantedKey = indoor ? 'room' : `sky:${String(Math.round(light.hour / SKY.env.step))}`;
    const g = this.grade;
    g.exposure = light.exposure;
    g.saturation = light.saturation;
    g.contrast = light.contrast;
    g.tint.setHex(light.tint);
    g.lift.setHex(light.lift);
    g.vignette = light.vignette;
    g.bloom = light.bloom;
    this.aim(this.focus.x, this.focus.y, this.focus.z);
  }
}
