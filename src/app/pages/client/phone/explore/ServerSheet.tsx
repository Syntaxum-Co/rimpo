import React, { useState } from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { BottomSheet, ListRow, TextEditSheet } from '../chrome';
import { parseServerName } from '../data/explore';
import * as listCss from '../conversations/conversations.css';

type ServerSheetProps = {
  open: boolean;
  servers: string[];
  /** The account's own server, marked as such. */
  own?: string;
  current: string;
  onSelect: (server: string) => void;
  onAdd: () => void;
  onClose: () => void;
};

/** Which server's public rooms Explore lists: yours, the configured ones, or another. */
export function ServerSheet({
  open,
  servers,
  own,
  current,
  onSelect,
  onAdd,
  onClose,
}: ServerSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} title={t('Pages.explore.server_title')}>
      {servers.map((server) => (
        <ListRow
          key={server}
          height={server === own ? 72 : 56}
          leading={
            <span className={listCss.sheetIcon}>
              <Icon src={Icons.Server} size="200" />
            </span>
          }
          title={server}
          subtitle={server === own ? t('Pages.explore.own_server') : undefined}
          trailing={
            server === current ? (
              <span role="img" aria-label={t('Phone.common.current')} className={listCss.check}>
                <Icon src={Icons.Check} size="200" />
              </span>
            ) : undefined
          }
          onClick={() => onSelect(server)}
        />
      ))}
      <ListRow
        height={56}
        leading={
          <span className={`${listCss.sheetIcon} ${listCss.sheetAction}`}>
            <Icon src={Icons.Plus} size="200" />
          </span>
        }
        title={<span className={listCss.sheetAction}>{t('Pages.explore.other_server')}</span>}
        onClick={onAdd}
      />
    </BottomSheet>
  );
}

/** Types another server's name, checked before its rooms are asked for. */
export function OtherServerSheet({
  open,
  onOpen,
  onClose,
}: {
  open: boolean;
  onOpen: (server: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [invalid, setInvalid] = useState(false);
  const close = () => {
    setInvalid(false);
    onClose();
  };
  return (
    <TextEditSheet
      open={open}
      title={t('Pages.explore.other_server')}
      label={t('Pages.explore.server_label')}
      initial=""
      helper={t('Pages.explore.server_helper')}
      error={invalid ? t('Pages.explore.server_invalid') : undefined}
      doneLabel={t('Pages.explore.show_rooms')}
      verbatim
      onDone={(value) => {
        const server = parseServerName(value);
        setInvalid(!server);
        if (server) onOpen(server);
      }}
      onClose={close}
    />
  );
}
