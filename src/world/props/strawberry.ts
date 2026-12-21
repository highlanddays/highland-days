import { BufferGeometry, CircleGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, type Material } from 'three';
import { STRAWBERRY_PLOT } from '../../config/world';
import { asset, assetReady, fit } from './assets';
import { color, textured, texturedBox } from './kit';
import { noShadow } from './flora';
import { pickIndex, varied } from './logic';
import { bedProfile, extrude, mulchProfile, strawberryLayout, type Extruded, type Point2 } from './strawberry-plan';
import { TEX } from './textures';

const geometries = new Map<string, BufferGeometry>();

function shared(key: string, build: () => Extruded): BufferGeometry {
  const cached = geometries.get(key);
  if (cached) return cached;
  const { positions, normals, uvs, indices } = build();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometries.set(key, geometry);
  return geometry;
}

function strip(name: string, profile: readonly Point2[], length: number, material: Material, z: number, y: number): Mesh {
  const mesh = new Mesh(
    shared(`${name}:${length.toFixed(3)}`, () => extrude(profile, length)),
    material,
  );
  mesh.position.set(0, y, z);
  mesh.name = name;
  return mesh;
}

let hole: BufferGeometry | null = null;
let plastic: MeshStandardMaterial | null = null;

function mulchMaterial(): MeshStandardMaterial {
  if (!plastic) {
    const { color: tint, roughness, metalness } = STRAWBERRY_PLOT.mulch;
    plastic = new MeshStandardMaterial({ map: TEX.mulch(), color: new Color(tint), roughness, metalness });
    plastic.name = 'mulsa';
    plastic.userData.shared = true;
  }
  return plastic;
}

function plantingHole(): BufferGeometry {
  if (!hole) {
    const { radius, segments } = STRAWBERRY_PLOT.hole;
    hole = new CircleGeometry(radius, segments).rotateX(-Math.PI / 2);
  }
  return hole;
}

export function strawberryPlot(cols: number, rows: number): Group {
  const rules = STRAWBERRY_PLOT;
  const layout = strawberryLayout(cols, rows);
  const g = new Group();
  g.name = 'kebun-stroberi';
  g.add(texturedBox(layout.width, rules.base, layout.depth, TEX.soil(), 1.2, 0, rules.base / 2, 0));
  const soil = textured(TEX.soil(), 1, 1);
  const mulch = mulchMaterial();
  const dark = color(rules.soil);
  const top = rules.base + rules.bed.height + rules.mulch.lip + rules.hole.lift;
  for (const z of layout.beds) {
    g.add(strip('bedengan', bedProfile(rules.bed), layout.length, soil, z, rules.base));
    g.add(strip('mulsa', mulchProfile(rules), layout.length + 2 * rules.mulch.lip, mulch, z, rules.base));
  }
  for (const plant of layout.plants) {
    const pit = new Mesh(plantingHole(), dark);
    pit.position.set(plant.x, top, plant.z);
    pit.userData.shadow = false;
    g.add(pit);
    const file = rules.files[pickIndex(rules.files.length, plant.seed)] ?? rules.files[0];
    if (!assetReady(file)) continue;
    const model = fit(asset(file), rules.plant * varied(plant.seed, rules.jitter));
    model.rotation.y = plant.seed * Math.PI * 2;
    model.position.set(plant.x, top - rules.hole.lift, plant.z);
    noShadow(model);
    g.add(model);
  }
  return g;
}
