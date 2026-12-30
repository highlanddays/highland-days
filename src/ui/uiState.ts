import type { I18nKey } from '../content/i18n';
import type { SceneKey } from '../scenes/keys';
import type { GraphicsSettings } from '../render/settings';
import type { AudioSettings } from '../config/audio';
import { createStore } from './store';
import type { DaySummary } from '../systems/time/summary';
import type { Toast } from './toasts';
import type { Clock } from '../core/state';
import type { PerfReading } from '../debug/perf';
import type { Weather } from '../systems/weather/logic';
import type { EmoteId } from '../entities/player/pose';

export interface UiState {
  scene: SceneKey | null;
  toasts: Toast[];
  download: DownloadView | null;
  preparing: boolean;
  fatal: I18nKey | null;
  prompt: InteractPrompt | null;
  dialog: DialogView | null;
  dialogLog: { speaker: string; text: string }[];
  dialogLogOpen: boolean;
  emoteWheel: EmoteChoice[] | null;
  fade: boolean;
  place: I18nKey | null;
  touch: boolean;
  debug: DebugInfo | null;
  debugLayers: { collision: boolean; grid: boolean };
  perf: PerfReading | null;
  graphics: GraphicsSettings | null;
  audio: AudioSettings | null;
  settingsOpen: boolean;
  settingsTab: 'graphics' | 'audio';
  help: 'auto' | 'open' | null;
  indoor: boolean;
  clock: Clock | null;
  weather: Weather | null;
  energy: EnergyView | null;
  daySummary: DaySummary | null;
}

export interface EnergyView {
  value: number;
  sleeping: boolean;
  soaking: boolean;
  sleepy: boolean;
}

export interface DownloadView {
  loaded: number;
  total: number;
  failed: boolean;
}

export interface DebugInfo {
  fps: number;
  ms: number;
  calls: number;
  triangles: number;
  area: string;
  x: number;
  y: number;
  height: number;
}

export interface DialogView {
  speaker: string;
  portrait: string;
  text: string;
  complete: boolean;
  choices: string[];
  choice: number;
}

export interface EmoteChoice {
  id: EmoteId;
  label: string;
}

export interface InteractPrompt {
  key: string;
  text: I18nKey;
  x: number;
  y: number;
}

export const uiStore = createStore<UiState>({
  scene: null,
  toasts: [],
  download: null,
  preparing: false,
  fatal: null,
  prompt: null,
  dialog: null,
  dialogLog: [],
  dialogLogOpen: false,
  emoteWheel: null,
  fade: false,
  place: null,
  touch: false,
  debug: null,
  debugLayers: { collision: true, grid: true },
  perf: null,
  graphics: null,
  audio: null,
  settingsOpen: false,
  settingsTab: 'graphics',
  help: null,
  indoor: false,
  clock: null,
  weather: null,
  energy: null,
  daySummary: null,
});

export function setActiveScene(scene: SceneKey): void {
  uiStore.set({ scene, preparing: false });
}
