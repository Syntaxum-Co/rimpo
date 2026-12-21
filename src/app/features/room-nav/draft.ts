import { Descendant, Text } from 'slate';
import { BlockType } from '../../components/editor/types';

const ATOMS: readonly string[] = [BlockType.Mention, BlockType.Emoticon, BlockType.Command];

/** Whether an unsent draft holds anything worth marking: text, a mention, an emoji, a command. */
export const hasDraft = (draft: readonly Descendant[]): boolean =>
  draft.some((node) => {
    if (Text.isText(node)) return node.text.trim() !== '';
    return ATOMS.includes(node.type) || hasDraft(node.children);
  });
