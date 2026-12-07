import { describe, expect, it } from 'vitest';
import { splitSelectorList, withoutHoverSelectors } from './touchHover';

describe('splitSelectorList', () => {
  it('splits at top-level commas only', () => {
    expect(splitSelectorList('.a:is(.b, .c) .d, [data-x="1,2"], .e')).toEqual([
      '.a:is(.b, .c) .d',
      '[data-x="1,2"]',
      '.e',
    ]);
  });
});

describe('withoutHoverSelectors', () => {
  it('leaves selector lists without :hover alone', () => {
    expect(withoutHoverSelectors('.a, .b:focus-visible')).toBe('.a, .b:focus-visible');
  });

  it('drops the hover half of a hover and focus pair', () => {
    expect(withoutHoverSelectors('.btn:hover, .btn:focus-visible')).toBe('.btn:focus-visible');
  });

  it('drops a rule that only applies on hover', () => {
    expect(withoutHoverSelectors('.row:hover .options')).toBeNull();
    expect(withoutHoverSelectors('button.x:hover:not(:disabled)')).toBeNull();
  });

  it('keeps selectors that only exclude hover', () => {
    expect(withoutHoverSelectors('.a:not(:hover)')).toBe('.a:not(:hover)');
  });

  it('does not mistake other pseudo-classes for :hover', () => {
    expect(withoutHoverSelectors('.a:hovered-like')).toBe('.a:hovered-like');
  });
});
