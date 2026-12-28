import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { AVATAR_PIPELINE, NPC_PIPELINE, npcModelOf } from '../../src/config/models.ts';

const root = join(import.meta.dirname, '..', '..');
const only = process.argv[2];
const blender = join(root, NPC_PIPELINE.blender);
const work = join(root, NPC_PIPELINE.work);
const run = (script: string, ...args: string[]) =>
  execFileSync(blender, ['-b', '--python', join(import.meta.dirname, script), '--', ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
const json = (path: string): Record<string, unknown> => JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;

if (!existsSync(blender)) throw new Error(`Blender tidak ada di ${NPC_PIPELINE.blender}`);
mkdirSync(work, { recursive: true });
mkdirSync(join(root, AVATAR_PIPELINE.source), { recursive: true });
const source = join(root, NPC_PIPELINE.source);
const done: string[] = [];
for (const folder of readdirSync(source).sort()) {
  const id = NPC_PIPELINE.folder.exec(folder)?.[0];
  if (!id) continue;
  const model = npcModelOf(id);
  if (only && !model.includes(only)) continue;
  const glb = readdirSync(join(source, folder)).filter((f) => f.toLowerCase().endsWith('.glb'));
  if (glb.length !== 1) continue;
  const input = join(source, folder, glb[0] ?? '');
  const specPath = join(root, AVATAR_PIPELINE.specs, `${model}.json`);
  const kept = existsSync(specPath) ? json(specPath) : null;
  const height = String(NPC_PIPELINE.height);
  let joints = kept?.locked === true ? kept.joints : null;
  if (!joints) {
    run('joints.py', input, join(work, `${model}-joints.json`), height);
    joints = json(join(work, `${model}-joints.json`)).joints;
  }
  run('face.py', input, join(work, `${model}-face.json`), height, join(work, model));
  const spec = {
    ...(kept ?? {}),
    source: relative(root, input).replaceAll('\\', '/'),
    height: NPC_PIPELINE.height,
    faces: NPC_PIPELINE.faces,
    apose: NPC_PIPELINE.apose,
    joints,
    face: { ...json(join(work, `${model}-face.json`)), ...(kept?.faceFix && typeof kept.faceFix === 'object' ? kept.faceFix : {}) },
  };
  writeFileSync(specPath, await format(JSON.stringify(spec), { ...(await resolveConfig(specPath)), filepath: specPath }));
  run('rig.py', specPath, join(root, AVATAR_PIPELINE.source, `${model}.glb`), join(work, model));
  done.push(model);
  console.log(`${model} siap`);
}
console.log(`${String(done.length)} model warga dipasang tulang`);
