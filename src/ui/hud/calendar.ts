import type { I18nKey } from '../../content/i18n';
import type { Season } from '../../core/state';
import type { Weekday } from '../../systems/time/logic';

export const WEEKDAY_KEY: Record<Weekday, I18nKey> = {
  monday: 'weekday.monday',
  tuesday: 'weekday.tuesday',
  wednesday: 'weekday.wednesday',
  thursday: 'weekday.thursday',
  friday: 'weekday.friday',
  saturday: 'weekday.saturday',
  sunday: 'weekday.sunday',
};

export const SEASON_KEY: Record<Season, I18nKey> = {
  spring: 'season.spring',
  summer: 'season.summer',
  autumn: 'season.autumn',
  winter: 'season.winter',
};
