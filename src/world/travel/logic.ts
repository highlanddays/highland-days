import type { AreaData, MapObject } from '../map/logic';
import { isI18nKey, type I18nKey } from '../../content/i18n';

export interface Destination {
  objectId: number;
  area: string;
  spawn: string;
  place: string;
}

export const destinationOf = (o: Pick<MapObject, 'id' | 'props'>): Destination | null =>
  typeof o.props.targetArea === 'string' && typeof o.props.targetSpawn === 'string'
    ? {
        objectId: o.id,
        area: o.props.targetArea,
        spawn: o.props.targetSpawn,
        place: typeof o.props.targetPlace === 'string' ? o.props.targetPlace : o.props.targetArea,
      }
    : null;

export function doorById(area: AreaData, id: number): Destination | null {
  const o = area.objects.find((d) => d.id === id && d.kind === 'door');
  return o ? destinationOf(o) : null;
}

export const placeKey = (areaId: string): I18nKey | null => {
  const key = `place.${areaId.replace(/_(\w)/g, (_, c: string) => c.toUpperCase())}`;
  return isI18nKey(key) ? key : null;
};

export function neighbours(area: Pick<AreaData, 'id' | 'objects'>): string[] {
  const out = new Set<string>();
  for (const o of area.objects) {
    if (o.kind !== 'door') continue;
    const d = destinationOf(o);
    if (d && d.area !== area.id) out.add(d.area);
  }
  return [...out];
}
