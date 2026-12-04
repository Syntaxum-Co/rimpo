import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useAlive } from '../../../../hooks/useAlive';
import { getDMRoomFor, isUserId } from '../../../../utils/matrix';
import { createDirectChat } from '../../../../features/create-chat';
import { getDirectCreateSearchParams } from '../../../pathSearchParam';
import { getDirectRoomPath } from '../../../pathUtils';
import { useDirectRooms } from '../../direct/useDirectRooms';
import { FormScreen, Section, SwitchRow, TextField } from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { failureKey } from '../data/native';
import * as css from './create.css';

/**
 * New message: a person's Matrix ID and whether the chat is encrypted, as Cinny's "Create
 * Chat". A profile's "Message" opens it with the ID filled in, or goes straight to the chat
 * that already exists. The chat replaces this screen, so back from it returns to Chats.
 */
export function NewMessage() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const navigate = useNavigate();
  const back = usePhoneBack();
  const [searchParams] = useSearchParams();
  const { userId: givenUserId } = getDirectCreateSearchParams(searchParams);
  const directs = useDirectRooms();
  const [userId, setUserId] = useState(givenUserId ?? '');
  const [encrypted, setEncrypted] = useState(true);
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const openChat = useCallback(
    (roomId: string) => navigate(getDirectRoomPath(roomId), { replace: true }),
    [navigate]
  );

  // A chat with that person already exists: open it instead.
  useEffect(() => {
    if (!givenUserId) return;
    const roomId = getDMRoomFor(mx, givenUserId)?.roomId;
    if (roomId && directs.includes(roomId)) openChat(roomId);
  }, [mx, givenUserId, directs, openChat]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const id = userId.trim();
    if (!isUserId(id)) {
      setInvalid(true);
      return;
    }
    setBusy(true);
    setError(undefined);
    createDirectChat(mx, id, encrypted).then(
      (roomId) => {
        if (alive()) openChat(roomId);
      },
      (failure) => {
        if (!alive()) return;
        setBusy(false);
        setError(t(failureKey(failure)));
      }
    );
  };

  return (
    <FormScreen title={t('Phone.new.message')} onBack={back}>
      <form onSubmit={submit} noValidate>
        <Section>
          <TextField
            label={t('Phone.create.user_id')}
            value={userId}
            placeholder={t('Phone.create.user_id_placeholder')}
            helper={t('Phone.create.user_id_helper')}
            error={invalid ? t('Phone.create.user_id_invalid') : undefined}
            onChange={(value) => {
              setUserId(value);
              setInvalid(false);
            }}
            autoFocus={!givenUserId}
            verbatim
          />
          <SwitchRow
            title={t('Phone.create.encryption')}
            subtitle={t('Phone.create.encryption_text')}
            checked={encrypted}
            disabled={busy}
            onChange={setEncrypted}
          />
        </Section>
        <div className={css.actions}>
          {error && (
            <p role="alert" className={css.failure}>
              {error}
            </p>
          )}
          <button type="submit" className={css.primaryAction} aria-disabled={busy || undefined}>
            {busy ? t('Phone.create.starting') : t('Phone.create.start_chat')}
          </button>
        </div>
      </form>
    </FormScreen>
  );
}
