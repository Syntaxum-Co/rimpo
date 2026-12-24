import { MASK_OPEN } from '../internal';
import { InlineMDRule } from './type';

const MIN_ANY = '(.+?)';
const URL_NEG_LB = '(?<!(https?|ftp|mailto|magnet):\\/\\/\\S*)';
const ESC_NEG_LB = '(?<!\\\\)';
const WORD = '\\p{L}\\p{N}';

const BOLD_MD_1 = '**';
// Not in a row of symbols, as in "*****": the same for "_____" below.
const BOLD_OPEN_1 = `${ESC_NEG_LB}\\*{2}(?!\\*+(?:\\s|$))`;
const BOLD_CLOSE_1 = `${ESC_NEG_LB}\\*{2}(?!\\*)`;
const BOLD_REG_1 = new RegExp(`${URL_NEG_LB}${BOLD_OPEN_1}${MIN_ANY}${BOLD_CLOSE_1}`);
export const BoldRule: InlineMDRule = {
  match: (text) => text.match(BOLD_REG_1),
  html: (parse, match) => {
    const [, , g2] = match;
    return `<strong data-md="${BOLD_MD_1}">${parse(g2)}</strong>`;
  },
};

const ITALIC_MD_1 = '*';
// Against the text on both sides, so "2 * 3 * 4" stays, and never half of a "**".
const ITALIC_OPEN_1 = '(?<![\\\\*])\\*(?![\\s*])';
const ITALIC_CLOSE_1 = '(?<![\\\\\\s*])\\*(?!\\*)';
const ITALIC_REG_1 = new RegExp(`${URL_NEG_LB}${ITALIC_OPEN_1}${MIN_ANY}${ITALIC_CLOSE_1}`);
export const ItalicRule1: InlineMDRule = {
  match: (text) => text.match(ITALIC_REG_1),
  html: (parse, match) => {
    const [, , g2] = match;
    return `<i data-md="${ITALIC_MD_1}">${parse(g2)}</i>`;
  },
};

const ITALIC_MD_2 = '_';
// The same, and never inside a word: "snake_case_words" stays.
const ITALIC_OPEN_2 = `(?<![\\\\_${WORD}])_(?![\\s_])`;
const ITALIC_CLOSE_2 = `(?<![\\\\\\s_])_(?![_${WORD}])`;
const ITALIC_REG_2 = new RegExp(`${URL_NEG_LB}${ITALIC_OPEN_2}${MIN_ANY}${ITALIC_CLOSE_2}`, 'u');
export const ItalicRule2: InlineMDRule = {
  match: (text) => text.match(ITALIC_REG_2),
  html: (parse, match) => {
    const [, , g2] = match;
    return `<i data-md="${ITALIC_MD_2}">${parse(g2)}</i>`;
  },
};

const UNDERLINE_MD_1 = '__';
const UNDERLINE_OPEN_1 = `(?<![\\\\_${WORD}])_{2}(?!_+(?:\\s|$))`;
const UNDERLINE_CLOSE_1 = `(?<!\\\\)_{2}(?![_${WORD}])`;
const UNDERLINE_REG_1 = new RegExp(
  `${URL_NEG_LB}${UNDERLINE_OPEN_1}${MIN_ANY}${UNDERLINE_CLOSE_1}`,
  'u'
);
export const UnderlineRule: InlineMDRule = {
  match: (text) => text.match(UNDERLINE_REG_1),
  html: (parse, match) => {
    const [, , g2] = match;
    return `<u data-md="${UNDERLINE_MD_1}">${parse(g2)}</u>`;
  },
};

const STRIKE_MD_1 = '~~';
const STRIKE_PREFIX_1 = `${ESC_NEG_LB}~{2}`;
const STRIKE_NEG_LA_1 = '(?!~)';
const STRIKE_REG_1 = new RegExp(
  `${URL_NEG_LB}${STRIKE_PREFIX_1}${MIN_ANY}${STRIKE_PREFIX_1}${STRIKE_NEG_LA_1}`
);
export const StrikeRule: InlineMDRule = {
  match: (text) => text.match(STRIKE_REG_1),
  html: (parse, match) => {
    const [, , g2] = match;
    return `<s data-md="${STRIKE_MD_1}">${parse(g2)}</s>`;
  },
};

const CODE_MD_1 = '`';
// Never part of a "```", which opens a code block.
const CODE_SYMBOL_1 = '(?<![\\\\`])`(?!`)';
const CODE_REG_1 = new RegExp(`${URL_NEG_LB}${CODE_SYMBOL_1}${MIN_ANY}${CODE_SYMBOL_1}`);
export const CodeRule: InlineMDRule = {
  match: (text) => text.match(CODE_REG_1),
  html: (parse, match) => {
    const [, , g2] = match;
    return `<code data-md="${CODE_MD_1}">${g2}</code>`;
  },
};

const SPOILER_MD_1 = '||';
const SPOILER_PREFIX_1 = `${ESC_NEG_LB}\\|{2}`;
const SPOILER_NEG_LA_1 = '(?!\\|)';
const SPOILER_REG_1 = new RegExp(
  `${URL_NEG_LB}${SPOILER_PREFIX_1}${MIN_ANY}${SPOILER_PREFIX_1}${SPOILER_NEG_LA_1}`
);
export const SpoilerRule: InlineMDRule = {
  match: (text) => text.match(SPOILER_REG_1),
  html: (parse, match) => {
    const [, , g2] = match;
    return `<span data-md="${SPOILER_MD_1}" data-mx-spoiler>${parse(g2)}</span>`;
  },
};

// A mention or a custom emoji can't be part of a link.
const LINK_ANY = `(?:(?!${MASK_OPEN}).)+?`;
const LINK_ALT = `\\[(${LINK_ANY})\\]`;
const LINK_URL = `\\((https?:\\/\\/${LINK_ANY})\\)`;
const LINK_REG_1 = new RegExp(`${LINK_ALT}${LINK_URL}`);
export const LinkRule: InlineMDRule = {
  match: (text) => text.match(LINK_REG_1),
  html: (parse, match) => {
    const [, g1, g2] = match;
    return `<a data-md href="${g2}">${parse(g1)}</a>`;
  },
};

export const INLINE_SEQUENCE_SET = '[*_~`|]';
// Between letters, or between spaces, these are never Markdown.
const HARMLESS_SEQ = `(?<=[${WORD}])_(?=[${WORD}])|(?<=\\s)\\*(?=\\s)`;
/** The symbols that need an escape to stay as they are. It takes the `u` flag. */
export const CAP_INLINE_SEQ = `${URL_NEG_LB}(?!${HARMLESS_SEQ})${INLINE_SEQUENCE_SET}`;
const ESC_SEQ_1 = `\\\\(${INLINE_SEQUENCE_SET})`;
const ESC_REG_1 = new RegExp(`${URL_NEG_LB}${ESC_SEQ_1}`);
export const EscapeRule: InlineMDRule = {
  match: (text) => text.match(ESC_REG_1),
  html: (parse, match) => {
    const [, , g2] = match;
    return g2;
  },
};
