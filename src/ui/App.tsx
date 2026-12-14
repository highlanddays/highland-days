import { SCENE } from '../scenes/keys';
import { FatalError } from './components/FatalError';
import { DownloadScreen } from './components/DownloadScreen';
import { PreparingScreen } from './components/PreparingScreen';
import { TitleOverlay } from './components/TitleOverlay';
import { ToastHost } from './components/ToastHost';
import { InteractPrompt } from './hud/InteractPrompt';
import { FadeOverlay } from './components/FadeOverlay';
import { DialogBox, DialogLog } from './dialog/DialogBox';
import { EmoteWheel } from './hud/EmoteWheel';
import { TouchControls } from './touch/TouchControls';
import { DebugPanel } from './debug/DebugPanel';
import { PerfPanel } from './debug/PerfPanel';
import { VersionBadge } from './components/VersionBadge';
import { GraphicsMenu, SettingsButton } from './menus/GraphicsMenu';
import { ControlsHint, HelpButton } from './hud/ControlsHint';
import { ClockHud } from './hud/ClockHud';
import { EnergyHud } from './hud/EnergyHud';
import { DaySummaryCard } from './hud/DaySummaryCard';
import { uiStore } from './uiState';
import { useStore } from './useStore';

export function App() {
  const scene = useStore(uiStore, (s) => s.scene);
  const download = useStore(uiStore, (s) => s.download);
  const fatal = useStore(uiStore, (s) => s.fatal);
  const preparing = useStore(uiStore, (s) => s.preparing);
  const dialog = useStore(uiStore, (s) => s.dialog !== null);
  const debug = useStore(uiStore, (s) => s.debug !== null);
  return (
    <div class="ui-root">
      {fatal && <FatalError message={fatal} />}
      {download && <DownloadScreen view={download} />}
      {preparing && !download && !fatal && <PreparingScreen />}
      {scene === SCENE.title && <TitleOverlay />}
      {scene === SCENE.title && <VersionBadge />}
      {scene === SCENE.world && <InteractPrompt />}
      {scene === SCENE.world && !dialog && <DaySummaryCard />}
      {scene === SCENE.world && !debug && (
        <div class="hud-corner">
          <ClockHud />
          <EnergyHud />
        </div>
      )}
      {scene === SCENE.world && !dialog && <TouchControls />}
      {scene === SCENE.world && !dialog && <EmoteWheel />}
      {scene === SCENE.world && <DialogBox />}
      {scene === SCENE.world && <DialogLog />}
      {scene === SCENE.world && <FadeOverlay />}
      {scene === SCENE.world && <DebugPanel />}
      <PerfPanel />
      {(scene === SCENE.title || scene === SCENE.world) && <SettingsButton />}
      {scene === SCENE.world && <HelpButton />}
      {scene === SCENE.world && <ControlsHint />}
      <GraphicsMenu />
      <ToastHost />
    </div>
  );
}
