import { describe, expect, it } from 'vitest';
import { Descendant, Node, Text } from 'slate';
import parse from 'html-dom-parser';
import { ChildNode, isTag, isText } from 'domhandler';
import { getMarkdownRanges } from './markdownRanges';
import { toMatrixCustomHTML } from './output';
import { htmlToEditorInput, plainToEditorInput } from './input';
import { createEmoticonElement, createMentionElement } from './utils';
import { BlockType } from './types';
import { InlineElement } from './slate';

const paragraph = (...children: InlineElement[]): Descendant => ({
  type: BlockType.Paragraph,
  children,
});
const written = (text: string): Descendant[] => text.split('\n').map((t) => paragraph({ text: t }));

const send = (children: Descendant[]): string =>
  toMatrixCustomHTML(children, {
    allowTextFormatting: true,
    allowBlockMarkdown: true,
    allowInlineMarkdown: true,
  });

const TAG_STYLES: Record<string, string> = {
  strong: 'bold',
  i: 'italic',
  u: 'underline',
  s: 'strike',
  code: 'code',
  span: 'spoiler',
  a: 'link',
  blockquote: 'quote',
  li: 'list',
  pre: 'codeblock',
};

/** Every character of the message as sent, with the styles it has there. */
const sentCharacters = (html: string): string[] => {
  const chars: string[] = [];
  const walk = (node: ChildNode, styles: string[]) => {
    if (isText(node)) {
      Array.from(node.data).forEach((char) => {
        if (char !== '\n') chars.push(`${char} ${styles.join(' ')}`);
      });
      return;
    }
    if (!isTag(node)) return;
    let style = /^h[1-6]$/.test(node.name) ? 'heading' : TAG_STYLES[node.name];
    if (node.name === 'code' && styles.includes('codeblock')) style = '';
    // Mentions and formatted text carry no data-md: the editor draws those by itself.
    if (style && !('data-md' in node.attribs) && !['li', 'code'].includes(node.name)) return;
    if (node.name === 'code' && style && !('data-md' in node.attribs)) return;
    const inside = style && !styles.includes(style) ? [...styles, style].sort() : styles;
    node.children.forEach((child) => walk(child, inside));
  };
  parse(html).forEach((node) => walk(node, []));
  return chars;
};

/** The same for what the editor shows, without the symbols it dims. */
const shownCharacters = (children: Descendant[]): string[] => {
  const ranges = getMarkdownRanges(children);
  const chars: string[] = [];
  children.forEach((block, index) => {
    Array.from(Node.texts(block)).forEach(([node, path]) => {
      const { text, ...marks } = node as Text;
      if (Object.keys(marks).length > 0) return;
      const own = ranges.filter((r) => r.anchor.path.join() === [index, ...path].join());
      let offset = 0;
      Array.from(text).forEach((char) => {
        const at = offset;
        offset += char.length;
        const range = own.find((r) => r.anchor.offset <= at && at < r.focus.offset);
        const styles = range?.markdown.split(' ') ?? [];
        if (!styles.includes('mark')) chars.push(`${char} ${styles.sort().join(' ')}`);
      });
    });
  });
  return chars;
};

const expectAgreement = (children: Descendant[]) => {
  expect(shownCharacters(children), JSON.stringify(children)).toEqual(
    sentCharacters(send(children))
  );
};

/** The text with what each styled piece is: "[bold:x]". Dimmed symbols are in "<>". */
const show = (text: string): string => {
  const ranges = getMarkdownRanges(written(text));
  return text
    .split('\n')
    .map((line, index) => {
      let out = '';
      let at = 0;
      ranges
        .filter((r) => r.anchor.path[0] === index)
        .forEach(({ anchor, focus, markdown }) => {
          const piece = line.slice(anchor.offset, focus.offset);
          out += line.slice(at, anchor.offset);
          out += markdown.endsWith('mark') ? `<${piece}>` : `[${markdown}:${piece}]`;
          at = focus.offset;
        });
      return out + line.slice(at);
    })
    .join('\n');
};

describe('Markdown while it is typed', () => {
  it.each([
    ['a **bold** b', 'a <**>[bold:bold]<**> b'],
    ['*one* and _two_', '<*>[italic:one]<*> and <_>[italic:two]<_>'],
    ['~~gone~~ ||hidden||', '<~~>[strike:gone]<~~> <||>[spoiler:hidden]<||>'],
    ['**a *b* c**', '<**>[bold:a ]<*>[bold italic:b]<*>[bold: c]<**>'],
    ['*a **b** c*', '<*>[italic:a ]<**>[italic bold:b]<**>[italic: c]<*>'],
    ['***both***', '<**><*>[bold italic:both]<*><**>'],
    ['`a * b * c`', '<`>[code:a * b * c]<`>'],
    ['[rimpo](https://rimpo.app/a_b_c)', '<[>[link:rimpo]<](https://rimpo.app/a_b_c)>'],
    ['# Title', '<# >[heading:Title]'],
    ['> said *so*', '<> >[quote:said ]<*>[quote italic:so]<*>'],
    ['- one\n10. ten', '<- >[list:one]\n<10. >[list:ten]'],
    ['```js\nconst a = *b*;\n```', '<```js>\n[codeblock:const a = *b*;]\n<```>'],
    ['\\*not this\\*', '<\\>*not this<\\>*'],
    ['\\# not this', '<\\># not this'],
  ])('styles %j', (text, expected) => {
    expect(show(text)).toBe(expected);
  });

  it.each([
    'snake_case_words and __dunder',
    'my_var_ é_isso_aí',
    '2 * 3 * 4',
    '**bold*',
    '**bold',
    '#channel',
    '-no',
    '# ',
    '- ',
    'https://rimpo.app/a_b_c_d and https://x.y/*z*',
    '```',
    '```\nopen fence',
    '_____ and *****',
    'name: ___ age: ___',
    'in 2026. yes',
    '2026. was good',
  ])('leaves %j alone', (text) => {
    expect(show(text)).toBe(text);
    expect(send(written(text))).toBe(`${text.replace(/\n/g, '<br/>')}<br/>`);
  });

  it('goes around mentions and emoji, in the editor and in the message', () => {
    const line = paragraph(
      { text: '**hi ' },
      createMentionElement('@ana:rimpo.app', '@Ana_*', false),
      { text: ' and ' },
      createEmoticonElement('mxc://rimpo.app/cat', 'cat'),
      createEmoticonElement('😀', 'grin'),
      { text: '** _x_' }
    );
    expect(send([line])).toBe(
      '<strong data-md="**">hi <a href="https://matrix.to/#/@ana:rimpo.app">@Ana_*</a> and ' +
        '<img data-mx-emoticon src="mxc://rimpo.app/cat" alt="cat" title="cat" height="32" />' +
        '😀</strong> <i data-md="_">x</i><br/>'
    );
    expect(getMarkdownRanges([line]).map((r) => [r.anchor.path[1], r.markdown])).toEqual([
      [0, 'mark'],
      [0, 'bold'],
      [2, 'bold'],
      [5, 'mark'],
      [5, 'mark'],
      [5, 'italic'],
      [5, 'mark'],
    ]);
  });

  it('never puts a mention inside the address of a link', () => {
    const mention = createMentionElement('@ana:rimpo.app', '@Ana', false);
    const line = paragraph({ text: '[a](https://x/' }, mention, { text: ')' });
    expect(send([line])).toBe(
      '[a](https://x/<a href="https://matrix.to/#/@ana:rimpo.app">@Ana</a>)<br/>'
    );
    expect(getMarkdownRanges([line])).toEqual([]);
  });

  it('leaves text formatted with the toolbar as it is', () => {
    const line = paragraph({ text: 'a ' }, { text: '*b*', bold: true } as Text, { text: ' *c*' });
    expect(send([line])).toBe('a <strong>*b*</strong> <i data-md="*">c</i><br/>');
    expect(getMarkdownRanges([line]).map((r) => r.anchor.path)).toEqual([
      [0, 2],
      [0, 2],
      [0, 2],
    ]);
  });

  it('agrees with what is sent, whatever is written', () => {
    // A small generator with a fixed seed, so that a failure can be repeated.
    let seed = 7;
    const random = (max: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % max;
    };
    const parts =
      '* ** _ __ ~~ || ` ``` \\ # > < & " \' - 1. 12. a. [ ]( ) https://x.y/a_b a B é ש 😀 7 .'
        .split(' ')
        .concat(' ', ' ', ' ', '\n', '\n', '# ', '> ', '- ', '[a](https://x.y/z_w_)', '*b*');
    for (let i = 0; i < 6000; i += 1) {
      const text = Array.from({ length: 1 + random(16) }, () => parts[random(parts.length)]);
      expectAgreement(written(text.join('')));
    }
    for (let i = 0; i < 2000; i += 1) {
      const children = Array.from({ length: 1 + random(5) }, (): InlineElement[] => {
        const text = Array.from({ length: random(6) }, () => parts[random(parts.length)]).join('');
        const inline = [
          createMentionElement('@ana:rimpo.app', '@Ana', false),
          createEmoticonElement('mxc://rimpo.app/cat', 'cat'),
          { text: 'x*y', bold: true, italic: true },
        ][random(3)];
        return [{ text: text.replace(/\n/g, ' ') }, inline];
      });
      expectAgreement([paragraph(...children.flat(), { text: '' }), ...written('*a*\n- b')]);
    }
  });

  it('shows a formatted message that is edited as it was written', () => {
    const text = '**bold** snake_case 2 * 3\n- one\n- two\n10. ten\nhttps://x.y/a_b \\*no\\*';
    const html = send(written(text));
    const nodes = htmlToEditorInput(html, true);
    expect(nodes.map((node) => Node.string(node)).join('\n')).toBe(text);
    expect(send(nodes)).toBe(html);
  });

  it('shows a plain message that is edited without needless escapes', () => {
    const texts = ['snake_case_words', '2 * 3 * 4', 'a*', '*a*', '- a', '\\*', '*a* b_c_d'];
    texts.forEach((text) => {
      const nodes = plainToEditorInput(text, true);
      expect(send(nodes)).toBe(`${text}<br/>`);
    });
    expect(Node.string(plainToEditorInput('snake_case_words', true)[0])).toBe('snake_case_words');
  });
});
