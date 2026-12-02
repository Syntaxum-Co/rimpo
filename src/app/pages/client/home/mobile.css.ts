import { globalStyle, style } from '@vanilla-extract/css';
import { color, config } from 'folds';

export const Conversations = style({
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  minWidth: 0,
  minHeight: 0,
  background: color.Background.Container,
  color: color.Background.OnContainer,
});

export const Header = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '12px 18px',
});

export const Title = style({ margin: 0, fontSize: '1.65rem', fontWeight: 700 });

export const Filters = style({
  display: 'flex',
  gap: 8,
  overflowX: 'auto',
  flexShrink: 0,
  padding: '0 18px 10px',
});

export const Filter = style({
  flexShrink: 0,
  minHeight: 44,
  padding: '0 13px',
  border: `1px solid ${color.SurfaceVariant.ContainerLine}`,
  borderRadius: config.radii.R400,
  background: color.Surface.Container,
  color: color.Surface.OnContainer,
  selectors: {
    '&[aria-pressed="true"]': {
      background: color.Primary.Container,
      color: color.Primary.OnContainer,
    },
  },
});

export const List = style({ flex: 1, overflowY: 'auto' });
export const Empty = style({ padding: '20px 18px' });
export const Row = style({
  display: 'grid',
  gridTemplateColumns: '48px minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: 12,
  minHeight: 76,
  padding: '10px 18px',
  color: 'inherit',
  textDecoration: 'none',
  borderBottom: `1px solid ${color.SurfaceVariant.ContainerLine}`,
});
export const Avatar = style({
  display: 'grid',
  placeItems: 'center',
  overflow: 'hidden',
  width: 48,
  height: 48,
  borderRadius: '50%',
  background: color.Primary.Container,
  color: color.Primary.OnContainer,
  fontWeight: 700,
});
export const Summary = style({ display: 'grid', gap: 4, minWidth: 0 });
export const Name = style({ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
export const Preview = style([Name, { opacity: 0.72, fontSize: '0.875rem' }]);
export const Meta = style({
  display: 'grid',
  justifyItems: 'end',
  alignSelf: 'start',
  gap: 6,
  fontSize: '0.75rem',
});
export const Unread = style({
  background: color.Primary.Main,
  width: 8,
  height: 8,
  borderRadius: '50%',
});

export const MobileBar = style({
  width: '100%',
  minWidth: 0,
  background: color.Background.Container,
  color: color.Background.OnContainer,
  borderTop: `1px solid ${color.Background.ContainerLine}`,
  paddingBottom: 8,
});
export const MobileActions = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-evenly',
  gap: 4,
  padding: '6px 8px 0',
});
export const MobileSpaces = style({
  display: 'flex',
  overflowX: 'auto',
  selectors: { '&:empty': { display: 'none' } },
});
globalStyle(`${MobileSpaces} > div`, {
  width: 'max-content',
  minWidth: '100%',
  flexDirection: 'row',
  justifyContent: 'flex-start',
  padding: '4px 10px',
});
