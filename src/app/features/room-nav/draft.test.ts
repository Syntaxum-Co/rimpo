import { describe, expect, it } from 'vitest';
import { BlockType } from '../../components/editor/types';
import { hasDraft } from './draft';

const paragraph = (...children: never[]) => ({ type: BlockType.Paragraph, children } as never);

describe('hasDraft', () => {
  it('ignores an untouched or blank composer', () => {
    expect(hasDraft([])).toBe(false);
    expect(hasDraft([paragraph({ text: '' } as never)])).toBe(false);
    expect(hasDraft([paragraph({ text: '  ' } as never), paragraph({ text: '' } as never)])).toBe(
      false
    );
  });

  it('sees text at any depth', () => {
    expect(hasDraft([paragraph({ text: 'hi' } as never)])).toBe(true);
    expect(
      hasDraft([
        {
          type: BlockType.UnorderedList,
          children: [{ type: BlockType.ListItem, children: [{ text: 'one' }] }],
        } as never,
      ])
    ).toBe(true);
  });

  it('sees a mention, whose own text is empty', () => {
    const mention = { type: BlockType.Mention, id: '@bob:x', children: [{ text: '' }] } as never;
    expect(hasDraft([paragraph({ text: '' } as never, mention)])).toBe(true);
  });
});
