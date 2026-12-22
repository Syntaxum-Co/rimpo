import React, { useState } from 'react';
import classNames from 'classnames';
import { Icon, Spinner } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useRoom } from '../../../../hooks/useRoom';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { UserAvatar } from '../../../../components/user-avatar';
import { useWorkSourcesEditor } from '../../../../features/work-notices/useWorkSourcesEditor';
import { mxcUrlToHttp } from '../../../../utils/matrix';
import { nameInitials } from '../../../../utils/common';
import type { Person } from '../data/people';
import { BottomSheet, ListRow, Section, ValueRow } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import * as formCss from '../chrome/forms.css';
import { searchForm, searchInput } from '../create/create.css';
import { RowIcon } from '../settings/common';
import * as css from './workSources.css';

/** Room settings: the accounts whose work notices the room shows as cards. */
export function WorkSourcesSection() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const { shown, canEdit, accounts, suggestions, searchable, busy, error, trust, distrust } =
    useWorkSourcesEditor(useRoom());
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  if (!shown) return null;

  const action = (userId: string, trusted: boolean) => {
    if (busy === userId) return <Spinner variant="Secondary" size="100" />;
    return (
      <span className={trusted ? css.remove : css.trust}>
        {t(trusted ? 'WorkNotices.sources.remove' : 'WorkNotices.sources.trust')}
      </span>
    );
  };
  const row = ({ userId, name, avatarMxc }: Person, trusted: boolean) => (
    <ListRow
      key={userId}
      height={56}
      leading={
        <PhoneAvatar size={32} shape="circle">
          <UserAvatar
            userId={userId}
            src={
              (avatarMxc && mxcUrlToHttp(mx, avatarMxc, useAuthentication, 64, 64, 'crop')) ||
              undefined
            }
            alt={name}
            renderFallback={() => nameInitials(name)}
          />
        </PhoneAvatar>
      }
      title={name}
      subtitle={name === userId ? undefined : userId}
      trailing={canEdit && action(userId, trusted)}
      onClick={canEdit ? () => (trusted ? distrust(userId) : trust(userId)) : undefined}
    />
  );
  const candidates = open ? suggestions(searchable ? query : '') : [];

  return (
    <Section title={t('WorkNotices.title')}>
      <ValueRow
        leading={<RowIcon src={Icons.PullRequest} />}
        title={t('WorkNotices.sources.title')}
        value={
          accounts.length === 0
            ? t('WorkNotices.sources.none')
            : t('WorkNotices.sources.count', { count: accounts.length })
        }
        onClick={() => {
          setQuery('');
          setOpen(true);
        }}
      />
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('WorkNotices.sources.title')}
      >
        <p className={formCss.sheetText}>{t('WorkNotices.sources.text')}</p>
        {error && (
          <p role="alert" className={classNames(formCss.sheetText, css.error)}>
            {t(error)}
          </p>
        )}
        {accounts.length > 0 && (
          <div role="group" aria-label={t('WorkNotices.sources.title')}>
            {accounts.map((account) => row(account, true))}
          </div>
        )}
        {searchable && (
          <form
            role="search"
            className={classNames(searchForm, css.search)}
            onSubmit={(event) => event.preventDefault()}
          >
            <Icon size="100" src={Icons.Search} />
            <input
              type="search"
              className={searchInput}
              aria-label={t('WorkNotices.sources.find')}
              placeholder={t('WorkNotices.sources.find')}
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </form>
        )}
        <div className={searchable ? css.people : undefined}>
          {candidates.map((candidate) => row(candidate, false))}
          {searchable && candidates.length === 0 && (
            <p className={formCss.sheetText}>{t('WorkNotices.sources.no_match')}</p>
          )}
        </div>
      </BottomSheet>
    </Section>
  );
}
