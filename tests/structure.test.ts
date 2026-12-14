import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const words = (s: string) => s.trim().split(/\s+/);
const SYSTEMS = words(`time:11 weather:11 farming:12 animals:12 inventory:12 economy:13 shops:13 careers:13 bank:13
  housing:14 vehicles:14 outfits:15 needs:16 relationship:16 family:17 npc:18 dialog:18 quests:19 cutscene:19 events:19
  fishing:20 cooking:20 crafting:20 exploration:20 photo:20 collections:21 progression:21 audio:41 download:42 emote:40`).map(
  (s) => s.split(':') as [string, string],
);
const DIRECTORIES = words(`supabase/migrations scripts tests e2e
  public/assets/maps public/assets/sprites public/assets/characters public/assets/portraits
  public/assets/ui public/assets/fonts public/assets/licenses public/assets/audio/music public/assets/audio/sfx
  public/assets/audio/ambience public/assets/audio/blips src/content/npcs src/content/dialogs src/content/quests
  src/content/cutscenes src/content/i18n src/ui/hud src/ui/phone src/ui/menus
  src/ui/dialog src/ui/components src/ui/styles`);
const FILES = words(`src/main.ts src/config/game.ts src/config/balance.ts
  src/core/state/index.ts src/core/commands/index.ts src/core/events/index.ts src/core/rng.ts src/core/clock.ts
  src/core/logger.ts src/scenes/index.ts src/entities/index.ts src/input/index.ts src/ui/index.ts src/net/index.ts
  src/net/voice/index.ts src/save/index.ts src/save/migrations/index.ts src/content/index.ts src/utils/index.ts`);
const isDir = (p: string) => existsSync(join(root, p)) && statSync(join(root, p)).isDirectory();
const docs = isDir('docs') ? readdirSync(join(root, 'docs')) : null;

describe('struktur proyek (docs/02 §2)', () => {
  it.each(DIRECTORIES)('folder %s ada', (dir) => {
    expect(isDir(dir)).toBe(true);
  });
  it.each(FILES)('file %s ada', (file) => {
    expect(existsSync(join(root, file))).toBe(true);
  });
  it.each(SYSTEMS)('sistem %s punya index.ts', (name) => {
    expect(existsSync(join(root, 'src/systems', name, 'index.ts'))).toBe(true);
  });
  it.skipIf(docs === null).each(SYSTEMS)('sistem %s punya dokumen desain docs/%s-* (lokal, docs di repo private)', (_, doc) => {
    expect(docs?.some((f) => f.startsWith(`${doc}-`))).toBe(true);
  });
  it('folder sumber Tiled lama & folder kosong tidak ada lagi', () => {
    expect(isDir('maps')).toBe(false);
    expect(isDir('api')).toBe(false);
  });
  it('tidak ada folder sistem di luar daftar', () => {
    expect(readdirSync(join(root, 'src/systems')).sort()).toEqual(SYSTEMS.map(([name]) => name).sort());
  });
  it('tanpa konten pribadi di repo (ADR-043)', () => {
    expect(existsSync(join(root, 'src/content/personal'))).toBe(false);
    expect(existsSync(join(root, 'src/content/personal.example'))).toBe(false);
  });
});
