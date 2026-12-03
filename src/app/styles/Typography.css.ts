import { globalStyle } from '@vanilla-extract/css';
import { config, configClass } from 'folds';

// folds keeps its own font stack in `config.font.Inter` (InterVariable, then system
// fonts). Point it at the bundled Inter Variable so no text falls back to the system font.
globalStyle(`body.${configClass}`, {
  vars: {
    [config.font.Inter]: 'var(--font-primary)',
  },
});

// Times, counters and numeric badges keep their width as digits change.
globalStyle('time', {
  fontVariantNumeric: 'tabular-nums',
});
