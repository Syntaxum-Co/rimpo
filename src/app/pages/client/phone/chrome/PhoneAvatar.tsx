import React, { ReactNode } from 'react';
import { Avatar, toRem } from 'folds';
import { nameInitials } from '../../../../utils/common';
import colorMXID from '../../../../../util/colorMXID';
import * as css from './chrome.css';

type PhoneAvatarProps = {
  size: 32 | 36 | 48 | 64 | 96;
  shape: keyof typeof css.avatarShape;
  children: ReactNode;
};

/** A folds avatar at a phone size: 48 dp in lists, 32 dp in the bar and sheets. */
export function PhoneAvatar({ size, shape, children }: PhoneAvatarProps) {
  return (
    <Avatar
      aria-hidden
      className={css.avatarShape[shape]}
      style={{ width: toRem(size), height: toRem(size), fontSize: toRem(size * 0.4) }}
    >
      {children}
    </Avatar>
  );
}

/** Initials on a tint of the room's own hue, for rooms without a picture. */
export function TintedInitials({ id, name }: { id: string; name: string }) {
  return (
    <span className={css.tint} style={{ ['--phone-tint' as string]: colorMXID(id) }}>
      {nameInitials(name)}
    </span>
  );
}
