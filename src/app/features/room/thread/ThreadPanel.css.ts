import { style } from '@vanilla-extract/css';
import { config, toRem } from 'folds';

export const ThreadPanel = style({
  width: toRem(400),
  maxWidth: '100vw',
  minHeight: 0,
});

export const ThreadPanelFullScreen = style({
  width: '100%',
});

export const ThreadPanelHeader = style({
  flexShrink: 0,
  padding: `0 ${config.space.S200} 0 ${config.space.S300}`,
  borderBottomWidth: config.borderWidth.B300,
});

export const ThreadPanelComposer = style({
  padding: `0 ${config.space.S400} ${config.space.S400}`,
});
