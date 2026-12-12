import { AUDIO } from '../config/audio';
import { DOWNLOAD } from '../config/download';
import { FONTS_TO_PRELOAD, FONT_LOAD_TIMEOUT_MS } from '../config/ui';
import { AREA_ID_PATTERN } from '../config/world';
import { logger } from '../core/logger';
import type { Engine, GameScene } from '../engine/engine';
import { pickFormat } from '../systems/audio/engine';
import { downloadAssets, downloadStats, planDownload, pruneAssets, registerWorker, totalBytes, type Asset } from '../systems/download';
import { uiStore } from '../ui/uiState';
import { waitForFonts } from '../utils/fonts';
import { loadSurfaces } from '../render/surfaces';
import { groundTextures } from '../render/ground';
import { profile } from '../render/look';
import { SCENE } from './keys';
import type { WorldScene } from './WorldScene';

const untilRetry = () =>
  new Promise<void>((resolve) => {
    const off = uiStore.subscribe((state) => {
      if (state.download?.failed) return;
      off();
      resolve();
    });
  });

async function downloadCore(assets: readonly Asset[]): Promise<void> {
  const total = totalBytes(assets);
  for (;;) {
    try {
      const stats = await downloadAssets(assets, ({ loaded }) => {
        if (loaded < total || uiStore.get().download) uiStore.set({ download: { loaded, total, failed: false } });
      });
      Object.assign(downloadStats, stats);
      return;
    } catch (error) {
      logger.info('unduh aset gagal', error);
      uiStore.set({ download: { loaded: uiStore.get().download?.loaded ?? 0, total, failed: true } });
      await untilRetry();
    }
  }
}

export class PreloadScene implements GameScene {
  readonly key = SCENE.preload;
  private readonly target: WorldScene;
  prepare: () => Promise<void> = () => Promise.resolve();
  constructor(world: WorldScene) {
    this.target = world;
  }

  async enter(engine: Engine): Promise<void> {
    uiStore.set({ preparing: true });
    await this.prepare();
    const plan = planDownload(
      __ASSET_MANIFEST__,
      pickFormat(),
      AUDIO.formats.map((f) => f.ext),
      DOWNLOAD.later,
      profile().texture,
    );
    await pruneAssets([...plan.core, ...plan.later]).catch((error: unknown) => {
      logger.info('cache aset tidak bisa dirapikan', error);
    });
    await downloadCore(plan.core);
    uiStore.set({ download: null, preparing: true });
    registerWorker();
    void loadSurfaces().catch(() => undefined);
    void groundTextures().catch(() => undefined);
    await waitForFonts(document.fonts, FONTS_TO_PRELOAD, FONT_LOAD_TIMEOUT_MS);
    void downloadAssets(plan.later).catch((error: unknown) => {
      logger.info('unduh aset tambahan gagal', error);
    });
    const area = new URLSearchParams(location.search).get('area');
    if (area && AREA_ID_PATTERN.test(area)) {
      this.target.goto(area);
      void engine.start(SCENE.world);
    } else void engine.start(SCENE.title);
  }
}
