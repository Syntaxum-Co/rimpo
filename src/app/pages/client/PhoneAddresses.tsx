import React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { SettingsPages } from '../../features/settings/settingsPages';
import { getHomePath } from '../pathUtils';

/** Router state for the start page: opens the settings window there. */
export type StartPageState = { settings?: SettingsPages } | null;

const settingsPage = (section?: string): SettingsPages =>
  Object.values(SettingsPages).find((page) => page === section) ?? SettingsPages.AccountPage;

/**
 * On the desktop, for an address only phones have a screen for. A window made wider, or a link
 * from a phone, brings one here.
 */
export function SettingsAddress({ section: fixed }: { section?: SettingsPages }) {
  const { section } = useParams();
  const state: StartPageState = { settings: fixed ?? settingsPage(section) };
  return <Navigate to={getHomePath()} state={state} replace />;
}

/** A room's phone screens (info, a thread, settings): the room itself, at the thread's message. */
export function RoomAddress() {
  const { roomIdOrAlias = '', threadRootId } = useParams();
  const room = encodeURIComponent(roomIdOrAlias);
  const event = threadRootId ? `${encodeURIComponent(threadRootId)}/` : '';
  return <Navigate to={`../${room}/${event}`} replace />;
}
