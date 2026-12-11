import { TENDA } from '../../config/world.ts';

export interface TendaSpec {
  terpal: string;
  mirror: boolean;
  seed: number;
}

export const DEFAULT_TENDA: TendaSpec = {
  terpal: TENDA.terpal[0],
  mirror: false,
  seed: 1,
};

export interface Footprint {
  x: number;
  z: number;
  w: number;
  d: number;
}

export function tendaLayout(spec: Pick<TendaSpec, 'mirror'>) {
  const { w, d, cart, table, bench } = TENDA;
  const side = spec.mirror ? -1 : 1;
  const cartAt = { x: side * (w / 2 - 0.2 - cart.w / 2), z: d / 2 - 0.25 - cart.d / 2 };
  const tableAt = { x: -side * (w / 2 - 0.3 - table.l / 2), z: -d / 2 + 0.55 + bench.gap + bench.w / 2 };
  return {
    side,
    cart: cartAt,
    table: tableAt,
    benches: [tableAt.z - bench.gap, tableAt.z + bench.gap],
  };
}

export function tendaBlocks(spec: Pick<TendaSpec, 'mirror'>): Footprint[] {
  const { cart, table, bench } = TENDA;
  const lay = tendaLayout(spec);
  return [
    { x: lay.cart.x, z: lay.cart.z, w: cart.w, d: cart.d },
    { x: lay.table.x, z: lay.table.z, w: table.l, d: bench.gap * 2 + bench.w },
  ];
}
