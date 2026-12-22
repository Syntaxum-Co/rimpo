import { globalStyle } from '@vanilla-extract/css';
import { config, configClass, toRem } from 'folds';

// folds keeps its own font stack in `config.font.Inter` (InterVariable, then system
// fonts). Point it at the bundled Inter Variable so no text falls back to the system font.
globalStyle(`body.${configClass}`, {
  vars: {
    [config.font.Inter]: 'var(--font-primary)',
    // Every control has the same 8 px corners; folds draws its `300` ones at 4 px.
    [config.radii.R300]: toRem(8),
  },
});

// A checkbox is too small for 8 px: it would look like a radio button.
globalStyle('input[type="checkbox"]', {
  vars: { [config.radii.R300]: toRem(4) },
});

// Times, counters and numeric badges keep their width as digits change.
globalStyle('time', {
  fontVariantNumeric: 'tabular-nums',
});
