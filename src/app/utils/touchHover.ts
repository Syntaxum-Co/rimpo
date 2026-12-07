// Touch screens keep `:hover` on the last element tapped, so hover backgrounds from shared and
// desktop styles stick after a tap. Where the primary pointer cannot hover, the phone UI drops
// the `:hover` selectors from the page's style sheets, including the ones lazy chunks add later.

/** Splits a selector list at its top-level commas (not inside parentheses, brackets or quotes). */
export const splitSelectorList = (list: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | undefined;
  let start = 0;
  for (let i = 0; i < list.length; i += 1) {
    const char = list[i];
    if (quote) {
      if (char === '\\') i += 1;
      else if (char === quote) quote = undefined;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth -= 1;
    else if (char === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts.filter(Boolean);
};

/** The selector with every `:not(…)` group removed. */
const withoutNegations = (selector: string): string => {
  let out = '';
  let i = 0;
  while (i < selector.length) {
    if (selector.startsWith(':not(', i)) {
      let depth = 0;
      let j = i + ':not'.length;
      do {
        if (selector[j] === '(') depth += 1;
        if (selector[j] === ')') depth -= 1;
        j += 1;
      } while (depth > 0 && j < selector.length);
      i = j;
    } else {
      out += selector[i];
      i += 1;
    }
  }
  return out;
};

const HOVER = /:hover(?![\w-])/;

/**
 * The selector list without the selectors that need `:hover`, `null` when none is left.
 * Selectors that only exclude hover (`:not(:hover)`) are kept.
 */
export const withoutHoverSelectors = (selectorText: string): string | null => {
  if (!HOVER.test(selectorText)) return selectorText;
  const kept = splitSelectorList(selectorText).filter(
    (selector) => !HOVER.test(withoutNegations(selector))
  );
  return kept.length ? kept.join(', ') : null;
};

type RuleList = { cssRules: CSSRuleList; deleteRule(index: number): void };

const stripRules = (list: RuleList): void => {
  for (let i = list.cssRules.length - 1; i >= 0; i -= 1) {
    const rule = list.cssRules[i];
    if (rule instanceof CSSStyleRule) {
      const kept = withoutHoverSelectors(rule.selectorText);
      if (kept === null) {
        list.deleteRule(i);
        // eslint-disable-next-line no-continue
        continue;
      }
      if (kept !== rule.selectorText) rule.selectorText = kept;
    }
    // Media, supports and layer blocks, and nested style rules.
    if ('cssRules' in rule && 'deleteRule' in rule) stripRules(rule as unknown as RuleList);
  }
};

const stripSheet = (sheet: CSSStyleSheet | null): void => {
  if (!sheet) return;
  try {
    stripRules(sheet);
  } catch {
    // A cross-origin sheet cannot be read; leave it as it is.
  }
};

let installed = false;

/** Drops hover styles for good on devices whose primary pointer cannot hover. Idempotent. */
export const dropHoverStylesOnTouch = (): void => {
  if (installed || typeof window.matchMedia !== 'function') return;
  if (!window.matchMedia('(hover: none)').matches) return;
  installed = true;
  Array.from(document.styleSheets).forEach(stripSheet);
  const sheetOf = (node: Node) => {
    if (node instanceof HTMLStyleElement) stripSheet(node.sheet);
    if (node instanceof HTMLLinkElement && node.rel === 'stylesheet') {
      if (node.sheet) stripSheet(node.sheet);
      else node.addEventListener('load', () => stripSheet(node.sheet), { once: true });
    }
  };
  new MutationObserver((records) => {
    records.forEach((record) => record.addedNodes.forEach(sheetOf));
  }).observe(document.head, { childList: true });
};
