import { Group } from 'three';
import { VEHICLES } from '../../config/world';
import { asset, assetReady, sizeOf } from './assets';
import { fitScale } from './logic';
import { weighted } from './variety';

export type VehicleId = keyof typeof VEHICLES;

export const VEHICLE_IDS = Object.keys(VEHICLES) as VehicleId[];

const WEIGHTS = Object.fromEntries(VEHICLE_IDS.map((id) => [id, VEHICLES[id].weight])) as Record<VehicleId, number>;

export const pickVehicle = (roll: number): VehicleId => weighted(WEIGHTS, roll);

export const vehicleFiles = (): string[] => VEHICLE_IDS.map((id) => VEHICLES[id].file);

export const vehicleReady = (id: VehicleId): boolean => assetReady(VEHICLES[id].file);

export function vehicle(id: VehicleId): Group {
  const spec = VEHICLES[id];
  const model = asset(spec.file);
  const size = sizeOf(model);
  const turn = new Group();
  if (size.z > size.x) turn.rotation.y = Math.PI / 2;
  turn.add(model);
  const g = new Group();
  g.add(turn);
  g.scale.setScalar(fitScale(Math.max(size.x, size.z), spec.length));
  g.name = 'motor';
  g.userData.vehicle = id;
  return g;
}
