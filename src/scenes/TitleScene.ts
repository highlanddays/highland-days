import { CINEMATIC, TITLE_START } from '../config/world';
import { rawContent } from '../content';
import { logger } from '../core/logger';
import type { Engine, GameScene } from '../engine/engine';
import type { SoundCues } from '../systems/audio/runtime';
import { track, type Track } from '../systems/cutscene/logic';
import { flightSchema, type FlightData } from '../systems/cutscene/schema';
import { uiStore } from '../ui/uiState';
import { SCENE } from './keys';
import type { WorldScene } from './WorldScene';

export class TitleScene implements GameScene {
  readonly key = SCENE.title;
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly cinematic = new URLSearchParams(location.search).get('cinematic') !== '0';
  private readonly flight: FlightData;
  private readonly path: Track;
  private engine: Engine | null = null;
  private visits = 0;
  private readonly world3d: WorldScene;
  sound: Pick<SoundCues, 'music'> = { music: () => undefined };

  constructor(world: WorldScene) {
    this.world3d = world;
    this.flight = flightSchema.parse(rawContent['title-flight.json']);
    this.path = track(this.flight.keys, CINEMATIC.samples);
  }

  get world(): WorldScene['world'] {
    return this.world3d.world;
  }

  async enter(engine: Engine): Promise<void> {
    const visit = ++this.visits;
    try {
      if (this.cinematic) await this.world3d.showcase(this.flight.area, this.path, this.flight.fog);
    } catch (error) {
      logger.warn(error);
    }
    if (visit !== this.visits) return;
    this.engine = engine;
    window.addEventListener('keydown', this.begin);
    window.addEventListener('pointerdown', this.begin);
  }

  exit(): void {
    this.visits++;
    this.engine = null;
    window.removeEventListener('keydown', this.begin);
    window.removeEventListener('pointerdown', this.begin);
  }

  private readonly begin = (event: KeyboardEvent | PointerEvent): void => {
    const engine = this.engine;
    if (!engine || uiStore.get().settingsOpen || ('repeat' in event && event.repeat) || ('button' in event && event.button > 0)) return;
    this.exit();
    this.world3d.goto(TITLE_START.area, TITLE_START.spawn);
    void engine.start(SCENE.world);
  };

  resize(width: number, height: number): void {
    this.world3d.resize(width, height);
  }

  update(dt: number, time: number): void {
    this.sound.music('title');
    this.world3d.fly(dt, time, this.still.matches ? 0 : time * this.flight.speed);
  }
}
