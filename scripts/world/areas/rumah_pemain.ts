import { VectorBuilder } from '../lib.ts';

const m = new VectorBuilder('rumah_pemain', 15, 9, { interior: true, cameraDistance: 18.5 });
m.floor('ceramic')
  .patchRect('wood_floor', -1, -1, 6, 11, 0.05)
  .prop('room', 7.5, 4.5, { w: 15, d: 9, wallColor: '#fbe3c8', trim: '#8a5a36' })
  .prop('partition', 5, 3, { length: 6, rotation: 90, wallColor: '#f6d3df' })
  .block(4.9, 0, 0.2, 6)
  .prop('partition', 10, 2.5, { length: 5, rotation: 90 })
  .block(9.9, 0, 0.2, 5)
  .object('spawn', 7.5, 8, { id: 'pintu' })
  .object('spawn', 2.5, 3.6, { id: 'kamar' })
  .exit(7.5, 9, 'bandung', 'depan_rumah_pemain', 'buahbatu')
  .object('zone', 0, 0, { name: 'room:kamar' }, 5, 9)
  .bed(1, 1.3, 1.3, 2.1, { color: '#f6c9d3' })
  .item('vanity', 3.6, 0.3, 1.1, 0.45)
  .item('wardrobe', 0.35, 5, 0.6, 1.4, { rotation: -90, color: '#f4e3d3' })
  .prop('rug', 2.7, 4, { w: 2.4, d: 2, color: '#e8b4bc' })
  .prop('wall_window', 2.2, 0, { curtain: '#f6c9d3' })
  .solid('pot', 4.4, 8.4, 0.5, { flower: '#e04a5a' })
  .item('tv', 7.5, 0.3, 1.8, 0.5)
  .item('bookshelf', 9.2, 0.25, 1.2, 0.4)
  .item('sofa', 7.5, 3.9, 2.2, 0.9, { rotation: 180, color: '#8e3b46' })
  .item('coffee_table', 7.5, 2.3, 1.1, 0.6)
  .prop('rug', 7.5, 2.6, { w: 3.2, d: 2.4, color: '#c9473d' })
  .prop('wall_frame', 6, 0, { color: '#9cc8e8' })
  .solid('pot', 5.5, 0.45, 0.5, { flower: '#f2c94c' })
  .item('kitchen', 12, 0.35, 3.6, 0.7)
  .item('fridge', 14.4, 0.4, 0.75, 0.7)
  .item('dining_table', 12.5, 3.6, 1.6, 2.2)
  .prop('wall_window', 14.95, 3.5, { curtain: '#f2c94c', rotation: 90 })
  .solid('pot', 14.5, 8.4, 0.5, { flower: '#f6f0ff' });

export default m;
