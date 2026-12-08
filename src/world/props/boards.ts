import { Group, MeshBasicMaterial } from 'three';
import { BULLETIN } from '../../config/world';
import { colorCards } from './bandung';
import { box, color, texturedBox } from './kit';
import { TEX, signTexture } from './textures';

export function bulletinBoard(label = ''): Group {
  const { w, h, post, frame, depth, notes, roof, header } = BULLETIN;
  const g = new Group();
  g.name = 'bulletin-board';
  const bottom = post - h - roof.gap;
  const middle = bottom + h / 2;
  for (const x of [-w / 2 - frame / 2, w / 2 + frame / 2]) g.add(texturedBox(frame, post, frame, TEX.planks(), 1.4, x, post / 2, 0));
  const panel = texturedBox(w, h, depth, TEX.planks(), 1.2, 0, middle, 0, BULLETIN.panel);
  panel.name = 'papan-gabus';
  g.add(panel);
  g.add(
    box(w + frame * 2, frame, depth + 0.04, color(BULLETIN.trim), 0, bottom - frame / 2, 0),
    box(w + frame * 2, frame, depth + 0.04, color(BULLETIN.trim), 0, bottom + h + frame / 2, 0),
  );
  const sheet = colorCards(notes, 0.006);
  sheet.position.set(0, middle, depth / 2 + 0.004);
  sheet.name = 'pengumuman';
  g.add(sheet);
  const pins = colorCards(
    notes.map((n) => ({ hex: BULLETIN.pin, x: n.x, y: n.y + n.h / 2 - 0.03, w: 0.025, h: 0.025 })),
    0.02,
  );
  pins.position.set(0, middle, depth / 2 + 0.01);
  g.add(pins);
  const slab = texturedBox(w + frame * 2 + roof.over * 2, 0.04, roof.depth, TEX.planks(), 1.4, 0, post + 0.02, -0.02, BULLETIN.trim);
  slab.rotation.x = roof.tilt;
  g.add(slab);
  if (label) {
    const tex = signTexture(label, header.background, header.ink);
    const canvas = tex.image as HTMLCanvasElement;
    const aspect = canvas.width / canvas.height;
    const height = Math.min(header.height, (w * 0.9) / aspect);
    const title = box(
      height * aspect,
      height,
      0.004,
      new MeshBasicMaterial({ map: tex }),
      0,
      bottom + h + frame / 2 + 0.01,
      depth / 2 + 0.03,
    );
    title.name = 'judul-papan';
    g.add(title);
  }
  return g;
}
