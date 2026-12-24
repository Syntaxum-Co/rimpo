import { MatchResult } from './internal';
import {
  BlockQuoteRule,
  CodeBlockRule,
  ESC_BLOCK_SEQ,
  HeadingRule,
  LIST_ITEM_REG,
  ListRule,
  QUOTE_LINE_PREFIX,
} from './block/rules';
import { LeveledRules } from './inline/parser';
import {
  BoldRule,
  CodeRule,
  EscapeRule,
  ItalicRule1,
  ItalicRule2,
  LinkRule,
  SpoilerRule,
  StrikeRule,
  UnderlineRule,
} from './inline/rules';
import { firstMatch } from './inline/runner';
import { InlineMDRule } from './inline/type';

/** What a piece of Markdown is. `Mark` is for the symbols, which the sent message leaves out. */
export enum MarkdownStyle {
  Mark = 'mark',
  Bold = 'bold',
  Italic = 'italic',
  Underline = 'underline',
  Strike = 'strike',
  Code = 'code',
  Spoiler = 'spoiler',
  Link = 'link',
  Heading = 'heading',
  Quote = 'quote',
  List = 'list',
  CodeBlock = 'codeblock',
}

/** Called in the order of the text, without overlaps, for each piece that has any style. */
export type MarkdownVisitor = (start: number, end: number, styles: MarkdownStyle[]) => void;

const WRAPPING_RULES = new Map<InlineMDRule, [style: MarkdownStyle, symbols: number]>([
  [BoldRule, [MarkdownStyle.Bold, 2]],
  [ItalicRule1, [MarkdownStyle.Italic, 1]],
  [ItalicRule2, [MarkdownStyle.Italic, 1]],
  [UnderlineRule, [MarkdownStyle.Underline, 2]],
  [StrikeRule, [MarkdownStyle.Strike, 2]],
  [SpoilerRule, [MarkdownStyle.Spoiler, 2]],
]);

/**
 * Finds the inline Markdown of a line, in the same order and with the same rules as
 * `parseInlineMD` turns it into HTML.
 *
 * @param text - The line.
 * @param at - Where the line starts, added to every position.
 * @param styles - The styles the whole line already has.
 * @param visit - Receives each styled piece.
 */
export const scanInlineMD = (
  text: string,
  at: number,
  styles: MarkdownStyle[],
  visit: MarkdownVisitor
): void => {
  if (text === '') return;
  const found = firstMatch(text, [CodeRule]) ?? firstMatch(text, LeveledRules);
  if (!found) {
    if (styles.length > 0) visit(at, at + text.length, styles);
    return;
  }
  const [rule, match] = found;
  const index = match.index ?? 0;
  const start = at + index;
  const end = start + match[0].length;
  const marks = [...styles, MarkdownStyle.Mark];

  scanInlineMD(text.slice(0, index), at, styles, visit);
  if (rule === CodeRule) {
    visit(start, start + 1, marks);
    visit(start + 1, end - 1, [...styles, MarkdownStyle.Code]);
    visit(end - 1, end, marks);
  } else if (rule === EscapeRule) {
    visit(start, start + 1, marks);
    if (styles.length > 0) visit(start + 1, end, styles);
  } else if (rule === LinkRule) {
    const altEnd = start + 1 + match[1].length;
    visit(start, start + 1, marks);
    scanInlineMD(match[1], start + 1, [...styles, MarkdownStyle.Link], visit);
    visit(altEnd, end, marks);
  } else {
    const [style, symbols] = WRAPPING_RULES.get(rule)!;
    visit(start, start + symbols, marks);
    scanInlineMD(
      match[0].slice(symbols, -symbols),
      start + symbols,
      styles.includes(style) ? styles : [...styles, style],
      visit
    );
    visit(end - symbols, end, marks);
  }
  scanInlineMD(text.slice(index + match[0].length), end, styles, visit);
};

const scanLines = (text: string, at: number, scan: (line: string, at: number) => void) => {
  let start = at;
  text.split('\n').forEach((line) => {
    scan(line, start);
    start += line.length + 1;
  });
};

/** A line with symbols before its content. */
const scanPrefixed = (
  line: string,
  at: number,
  prefix: number,
  style: MarkdownStyle,
  visit: MarkdownVisitor
) => {
  visit(at, at + prefix, [style, MarkdownStyle.Mark]);
  scanInlineMD(line.slice(prefix), at + prefix, [style], visit);
};

type BlockScanner = (match: MatchResult, at: number, visit: MarkdownVisitor) => void;

const scanCodeBlock: BlockScanner = ([block, , , code], at, visit) => {
  const codeStart = at + block.indexOf('\n') + 1;
  const codeEnd = codeStart + code.length;
  const marks = [MarkdownStyle.CodeBlock, MarkdownStyle.Mark];
  visit(at, codeStart, marks);
  visit(codeStart, codeEnd, [MarkdownStyle.CodeBlock]);
  visit(codeEnd, at + block.length, marks);
};

const scanQuote: BlockScanner = ([block], at, visit) =>
  scanLines(block, at, (line, lineAt) => {
    const prefix = line.match(QUOTE_LINE_PREFIX)?.[0].length ?? 0;
    if (prefix > 0) scanPrefixed(line, lineAt, prefix, MarkdownStyle.Quote, visit);
  });

const scanList: BlockScanner = ([block], at, visit) =>
  scanLines(block, at, (line, lineAt) => {
    const content = line.match(LIST_ITEM_REG)?.[3];
    if (content === undefined) return;
    scanPrefixed(line, lineAt, line.length - content.length, MarkdownStyle.List, visit);
  });

const scanHeading: BlockScanner = ([block, , content], at, visit) => {
  const line = block.replace(/\n$/, '');
  scanPrefixed(line, at, line.length - content.length, MarkdownStyle.Heading, visit);
};

// In the order in which `parseBlockMD` tries them.
const BLOCK_SCANNERS = [
  [CodeBlockRule, scanCodeBlock],
  [BlockQuoteRule, scanQuote],
  [ListRule, scanList],
  [HeadingRule, scanHeading],
] as const;

/**
 * Finds the Markdown of a text, with the same rules as `parseBlockMD` turns it into HTML.
 *
 * @param text - The text, one or more lines.
 * @param at - Where it starts, added to every position.
 * @param visit - Receives each styled piece.
 */
export const scanBlockMD = (text: string, at: number, visit: MarkdownVisitor): void => {
  if (text === '') return;
  for (let i = 0; i < BLOCK_SCANNERS.length; i += 1) {
    const [rule, scan] = BLOCK_SCANNERS[i];
    const match = rule.match(text);
    if (match) {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      scanBlockMD(text.slice(0, start), at, visit);
      scan(match, at + start, visit);
      scanBlockMD(text.slice(end), at + end, visit);
      return;
    }
  }
  scanLines(text, at, (line, lineAt) => {
    const escaped = line.match(ESC_BLOCK_SEQ);
    if (!escaped) {
      scanInlineMD(line, lineAt, [], visit);
      return;
    }
    visit(lineAt, lineAt + 1, [MarkdownStyle.Mark]);
    const rest = escaped[0].length;
    scanInlineMD(line.slice(rest), lineAt + rest, [], visit);
  });
};
