import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

const NAME_KEYS: Record<string, string> = {
  Founder: 'Pages.manage.role_founder',
  Manager: 'Pages.manage.role_manager',
  Admin: 'Pages.manage.role_admin',
  Moderator: 'Pages.manage.role_moderator',
  Member: 'Pages.manage.role_member',
  Muted: 'Pages.manage.role_muted',
};

/**
 * The name to show for a role. Default names stay in English in the data, because saving the
 * roles writes them to the room for everyone; only what is on screen is translated.
 */
export const usePowerTagName = (): ((name: string) => string) => {
  const { t } = useTranslation();

  return useCallback(
    (name) => {
      const [, base, level] = /^([A-Z][a-z]+)( -?\d+)?$/.exec(name) ?? [];
      const key = base ? NAME_KEYS[base] : undefined;
      return key ? `${t(key)}${level ?? ''}` : name;
    },
    [t]
  );
};
