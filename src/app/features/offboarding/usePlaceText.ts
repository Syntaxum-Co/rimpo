import { useTranslation } from 'react-i18next';
import { countPlaces, Place } from './plan';
import { Offboarding } from './useOffboarding';

const NAMES_SHOWN = 6;

/** Places in words: how many, which ones, and what is worth knowing about one. */
export const usePlaceText = (o: Pick<Offboarding, 'places' | 'block'>) => {
  const { t } = useTranslation();
  // i18next writes the list in the interface language ("a, b and c").
  const join = (items: string[]) => t('Offboarding.list', { items });

  /** "1 space and 6 rooms" */
  const counted = (places: readonly Place[]): string => {
    const { spaces, rooms } = countPlaces(places);
    const parts: string[] = [];
    if (spaces > 0) parts.push(t('Offboarding.spaces', { count: spaces }));
    if (rooms > 0) parts.push(t('Offboarding.rooms', { count: rooms }));
    return join(parts);
  };

  /** "general, random and 2 more"; places without a known name are only counted. */
  const names = (places: readonly Place[]): string => {
    const named = places.flatMap(({ name }) => name || []);
    const parts = named.slice(0, NAMES_SHOWN);
    const more = named.length - parts.length;
    if (more > 0) parts.push(t('Offboarding.more', { count: more }));
    const hidden = places.length - named.length;
    if (hidden > 0) parts.push(t('Offboarding.hidden', { count: hidden }));
    return join(parts);
  };

  const detail = (place: Place): string => {
    const parts: string[] = [];
    if (place.space) parts.push(t('Offboarding.space'));
    const parent = place.depth > 1 && o.places.find(({ id }) => id === place.parent)?.name;
    if (parent) parts.push(t('Offboarding.in_space', { space: parent }));
    if (place.presence === 'invited') parts.push(t('Offboarding.invited'));
    if (place.presence === 'asked') parts.push(t('Offboarding.asked'));
    if (place.door.rule === 'open') parts.push(t('Offboarding.open_door'));
    if (o.block && !place.canBlock) parts.push(t('Offboarding.no_block'));
    return parts.join(' · ');
  };

  return { counted, names, detail };
};
