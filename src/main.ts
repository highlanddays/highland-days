import { currentView, installViewScaling } from './config/game';
import { hashSeed } from './core/rng';
import { GameRuntime } from './core/runtime';
import { DEFAULT_BINDINGS } from './config/controls';
import { Engine } from './engine/engine';
import { InputState, attachKeyboard, attachPointer } from './input';
import { SCENE, createScenes } from './scenes';
import { mountUi } from './ui';
import { installTouchFullscreen } from './ui/fullscreen';
import { connectTouch } from './ui/touch/bridge';
import { debugRequested } from './debug/logic';
import { perfRequested } from './debug/perf';
import { PERF } from './config/graphics';
import { GraphicsRuntime } from './render/setup';
import { gpuName } from './render/bench';
import { connectAudio, connectGraphics } from './ui/graphicsBridge';
import { AudioRuntime } from './systems/audio/runtime';
import { uiStore } from './ui/uiState';
import { setupKtx2 } from './render/ktx2';
import { WorldClock, sameClock } from './systems/time/runtime';
import { hourOf } from './systems/time/logic';
import { LOCAL_PLAYER, energyView, restPort, sameEnergy } from './systems/needs/runtime';

const graphics = new GraphicsRuntime();
const createdAt = new Date().toISOString();
const runtime = GameRuntime.create({ householdId: 'local', seed: hashSeed(createdAt), createdAt });
const worldClock = new WorldClock(runtime);
runtime.subscribe((state) => {
  if (!sameClock(uiStore.get().clock, state.world.clock)) uiStore.set({ clock: { ...state.world.clock } });
  const energy = energyView(state.players[LOCAL_PLAYER].needs, state.world.clock.minute);
  if (!sameEnergy(uiStore.get().energy, energy)) uiStore.set({ energy });
});
worldClock.start();
const uiRoot = document.getElementById('ui');
if (uiRoot) mountUi(uiRoot, runtime.bus);
const gameRoot = document.getElementById('game');
if (!gameRoot) throw new Error('#game tidak ada');
const { scenes, world, title, preload } = createScenes();
const input = new InputState(DEFAULT_BINDINGS);
attachKeyboard(input, window, () => uiStore.get().settingsOpen);
uiStore.subscribe((s) => {
  if (s.settingsOpen) input.releaseAll();
});
attachPointer(input, gameRoot);
connectTouch(input);
world.notify = (key) => {
  runtime.bus.emit({ type: 'ui/toast', key });
};
if (debugRequested(location.search, __DEBUG_ALLOWED__)) world.enableDebug();
const engine = new Engine(gameRoot, scenes, currentView(), input);
setupKtx2(engine.renderer);
world.useClock(() => hourOf(worldClock.shared.nowMs()));
if (graphics.hour !== null) world.setHour(graphics.hour);
installViewScaling(engine);
graphics.attach(engine, [world.environment]);
preload.prepare = () => graphics.calibrate(gpuName(engine.renderer.getContext()));
connectGraphics(graphics);
const audio = new AudioRuntime();
audio.install();
world.sound = audio;
world.rest = restPort(runtime, () => worldClock.shared.nowMs());
title.sound = audio;
connectAudio(audio);
installTouchFullscreen();
if (perfRequested(location.search))
  setInterval(() => {
    uiStore.set({ perf: engine.perf.read() });
  }, 1000 / PERF.panelHz);
if (new URLSearchParams(location.search).get('diag') === '1')
  void import('./render/diagnose').then((m) => {
    m.scheduleDiagnosis(
      engine,
      () => engine.scene === SCENE.world,
      (lines) => {
        const out = document.createElement('pre');
        out.dataset.testid = 'diag';
        out.textContent = lines.join('\n');
        out.style.cssText =
          'position:fixed;left:8px;top:8px;z-index:9999;margin:0;padding:8px;font:12px/1.35 monospace;color:#fff;background:rgba(0,0,0,.82);white-space:pre-wrap;max-width:calc(100vw - 16px);pointer-events:none';
        document.body.append(out);
      },
    );
  });
void engine.start(SCENE.boot);

if (import.meta.env.MODE === 'test' || (import.meta.env.DEV && new URLSearchParams(location.search).has('test'))) {
  void import('./testing/hook').then(({ installTestHook }) => {
    installTestHook({ engine, runtime, world, graphics, audio, worldClock });
  });
}
