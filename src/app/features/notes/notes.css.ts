import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { RiseIn } from '../../styles/Motion.css';

export const Face = style({
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
});

export const FaceIcon = style({ width: '54%', height: '54%' });

export const NavError = style({
  margin: 0,
  padding: `${config.space.S100} ${config.space.S300}`,
  color: color.Critical.Main,
  fontSize: toRem(13),
  lineHeight: toRem(18),
});

export const KeyNotice = style([
  RiseIn,
  {
    flexShrink: 0,
    display: 'flex',
    gap: toRem(12),
    padding: `${toRem(12)} ${toRem(16)} ${toRem(4)}`,
    borderBottom: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
    backgroundColor: color.Surface.Container,
    color: color.Surface.OnContainer,
    fontSize: toRem(14),
    lineHeight: toRem(20),
  },
]);

// As wide as a sender's picture, so the text is on the edge of the notes below it.
export const KeyNoticeIcon = style({
  flexShrink: 0,
  width: toRem(36),
  display: 'flex',
  justifyContent: 'center',
  marginTop: toRem(1),
  color: color.Warning.Main,
});

export const KeyNoticeBody = style({ flexGrow: 1, minWidth: 0, maxWidth: toRem(640) });

export const KeyNoticeText = style({ margin: 0, overflowWrap: 'anywhere' });

export const KeyNoticeActions = style({
  display: 'flex',
  flexWrap: 'wrap',
  columnGap: toRem(20),
});

export const KeyNoticeButton = style([
  DefaultReset,
  FocusOutline,
  {
    minHeight: toRem(36),
    color: color.Primary.Main,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W600,
    textAlign: 'start',
    cursor: 'pointer',
    '@media': { '(pointer: coarse)': { minHeight: toRem(48) } },
  },
]);
