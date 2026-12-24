import { describe, expect, it } from 'vitest';
import { createEditor, Descendant, Editor, Node, Transforms } from 'slate';
import { continueList } from './listContinuation';
import { getMarkdownRanges, MarkdownRange } from './markdownRanges';
import { isMarkdownActive, MarkdownSymbol, toggleMarkdown } from './markdownFormat';
import { holdLine } from './useMarkdownDecorate';
import { BlockType } from './types';

const written = (text: string): Descendant[] =>
  text.split('\n').map((line) => ({ type: BlockType.Paragraph, children: [{ text: line }] }));

/** Breaks the line at "|", as Enter does. Returns the text with the cursor in it. */
const enter = (text: string): string | undefined => {
  const editor = createEditor();
  editor.children = written(text.replace('|', ''));
  const line = text.slice(0, text.indexOf('|')).split('\n');
  const point = { path: [line.length - 1, 0], offset: line[line.length - 1].length };
  Transforms.select(editor, point);
  if (!continueList(editor)) return undefined;
  editor.insertText('|');
  return editor.children.map((node) => Node.string(node)).join('\n');
};

describe('Enter in a Markdown list', () => {
  it.each([
    ['- one|', '- one\n- |'],
    ['* one|', '* one\n* |'],
    ['9. nine|', '9. nine\n10. |'],
    ['  - in|', '  - in\n  - |'],
    ['- one|two', '- one\n- |two'],
    ['- one\n- |', '- one\n|'],
    ['- one\n- |\nafter', '- one\n|\nafter'],
  ])('goes on with the list: %j', (text, expected) => {
    expect(enter(text)).toBe(expected);
  });

  it.each(['one|', '|- one', '-|one', '99. last|', 'a. Silva|', '```\n- one|', '\\- one|'])(
    'breaks the line as usual: %j',
    (text) => {
      expect(enter(text)).toBeUndefined();
    }
  );

  it('ends no list where only a mention is written', () => {
    const editor = createEditor();
    editor.isInline = (node) => node.type === BlockType.Mention;
    editor.isVoid = editor.isInline;
    editor.children = [
      {
        type: BlockType.Paragraph,
        children: [
          { text: '- ' },
          {
            type: BlockType.Mention,
            id: '@ana:rimpo.app',
            name: '@Ana',
            highlight: false,
            children: [{ text: '' }],
          },
          { text: '' },
        ],
      },
    ];
    Transforms.select(editor, Editor.end(editor, []));
    expect(continueList(editor)).toBe(true);
    expect(editor.children.map((node) => Node.string(node))).toEqual(['- ', '- ']);
  });
});

describe('a line an IME is writing in', () => {
  const pieces = (text: string, ranges: MarkdownRange[]) =>
    ranges.map(({ anchor, focus, markdown }) => [
      text.split('\n')[anchor.path[0]].slice(anchor.offset, focus.offset),
      markdown,
    ]);
  const hold = (from: string, to: string, line = 0) => {
    const shown = { children: written(from), ranges: getMarkdownRanges(written(from)) };
    const ranges = holdLine(shown, written(to), getMarkdownRanges(written(to)), line);
    return ranges && pieces(to, ranges);
  };

  it('keeps its pieces, which follow the text', () => {
    expect(hold('a **bold** b', 'a **bolder** b')).toEqual([
      ['**', 'mark'],
      ['bolder', 'bold'],
      ['**', 'mark'],
    ]);
    expect(hold('**bold** ', '**bold** n')).toEqual([
      ['**', 'mark'],
      ['bold', 'bold'],
      ['**', 'mark'],
    ]);
    expect(hold('**teh word**', '**the word**')).toEqual([
      ['**', 'mark'],
      ['the word', 'bold'],
      ['**', 'mark'],
    ]);
  });

  it('gets no new pieces and loses none', () => {
    expect(hold('# ', '# t')).toEqual([]);
    expect(hold('**bold**', '**bold**s')).toHaveLength(3);
    expect(hold('*one* two', '*one* twoo')).toHaveLength(3);
  });

  it('leaves the other lines alone, and gives up when lines come or go', () => {
    expect(hold('*a*\nb', '*a*\nbc', 1)).toEqual([
      ['*', 'mark'],
      ['a', 'italic'],
      ['*', 'mark'],
    ]);
    expect(hold('a', 'a\nb')).toBeUndefined();
  });
});

describe('formatting the selected text', () => {
  /** The selection is between "‹" and "›", in the text and in the result. */
  const toggle = (text: string, symbol: MarkdownSymbol): string => {
    const editor = createEditor();
    editor.children = written(text.replace(/[‹›]/g, ''));
    const place = (char: string) => {
      const before = text.slice(0, text.indexOf(char)).replace('‹', '').split('\n');
      return { path: [before.length - 1, 0], offset: before[before.length - 1].length };
    };
    Transforms.select(editor, { anchor: place('‹'), focus: place('›') });
    const active = isMarkdownActive(editor, symbol);
    toggleMarkdown(editor, symbol);
    expect(isMarkdownActive(editor, symbol)).toBe(!active);
    const { anchor, focus } = editor.selection!;
    Transforms.insertText(editor, '›', { at: focus });
    Transforms.insertText(editor, '‹', { at: anchor });
    return editor.children.map((node) => Node.string(node)).join('\n');
  };

  it.each<[string, MarkdownSymbol, string]>([
    ['so ‹good›', '**', 'so **‹good›**'],
    ['so **‹good›**', '**', 'so ‹good›'],
    ['so ‹**good**›', '**', 'so ‹good›'],
    ['so ‹good ›now', '`', 'so `‹good›` now'],
    ['**‹good›**', '*', '***‹good›***'],
    ['***‹good›***', '*', '**‹good›**'],
    ['***‹good›***', '**', '*‹good›*'],
    ['*‹good›*', '**', '***‹good›***'],
    ['a ‹b\n\nc› d', '~~', 'a ~~‹b~~\n\n~~c›~~ d'],
    ['~~‹b~~\nc›', '~~', '~~‹b~~\n~~c›~~'],
  ])('%j with %j', (text, symbol, expected) => {
    expect(toggle(text, symbol)).toBe(expected);
  });
});
