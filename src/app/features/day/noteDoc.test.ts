import { describe, expect, it } from 'vitest';
import {
  blockText,
  contentBytes,
  editContent,
  emptyDoc,
  isEmptyDoc,
  isNoteContent,
  noteContent,
  NoteDoc,
  noteExcerpt,
  readNote,
  sameDoc,
} from './noteDoc';

const doc: NoteDoc = {
  title: 'Launch <plan>',
  blocks: [
    { type: 'paragraph', children: [{ text: 'With ' }, { text: 'Ana', bold: true }] },
    { type: 'heading', children: [{ text: 'To do' }] },
    { type: 'check', done: true, children: [{ text: 'Book a room' }] },
    { type: 'check', children: [{ text: 'Banner & copy', bold: true, italic: true }] },
    { type: 'item', children: [{ text: 'Later' }] },
    { type: 'paragraph', children: [{ text: '' }] },
    { type: 'paragraph', children: [{ text: 'End' }] },
  ],
};

describe('note pages', () => {
  it('come back from the message they were written to', () => {
    const content = noteContent(doc, 'Untitled');
    expect(isNoteContent(content)).toBe(true);
    expect(sameDoc(readNote(content), doc)).toBe(true);
  });

  it('read well in an app that only shows text', () => {
    expect(noteContent(doc, 'Untitled').body).toBe(
      'Launch <plan>\nWith Ana\n# To do\n☑ Book a room\n☐ Banner & copy\n- Later\n\nEnd'
    );
    expect(noteContent(doc, 'Untitled').formatted_body).toContain('<h3>Launch &lt;plan&gt;</h3>');
  });

  it('keep having no title', () => {
    const untitled = { ...doc, title: ' ' };
    const content = noteContent(untitled, 'Untitled');
    expect(content.body.startsWith('Untitled\n')).toBe(true);
    expect(readNote(content).title).toBe('');
    expect(sameDoc(readNote(content), untitled)).toBe(true);
  });

  it('are read after another app changed them', () => {
    const plain = readNote({ msgtype: 'm.text', body: 'Title\none\n\ntwo' });
    expect(plain.title).toBe('Title');
    expect(plain.blocks.map(blockText)).toEqual(['one', '', 'two']);
    const html = readNote({
      body: 'x',
      format: 'org.matrix.custom.html',
      formatted_body:
        'Title<br>line <b>two</b><ul>\n<li>a<ul><li>b</li></ul></li>\n</ul><p>c<br/>d</p><script>e</script>',
    });
    expect(html.title).toBe('Title');
    expect(html.blocks.map((block) => [block.type, blockText(block)])).toEqual([
      ['paragraph', 'line two'],
      ['item', 'a'],
      ['item', 'b'],
      ['paragraph', 'c'],
      ['paragraph', 'd'],
      ['paragraph', 'e'],
    ]);
  });

  it('are empty until something is written', () => {
    expect(isEmptyDoc(emptyDoc())).toBe(true);
    expect(isEmptyDoc(doc)).toBe(false);
    expect(readNote({}).blocks).toHaveLength(1);
  });

  it('do not count empty lines at the end as a change', () => {
    const longer = { ...doc, blocks: [...doc.blocks, ...emptyDoc().blocks] };
    expect(sameDoc(doc, longer)).toBe(true);
    expect(sameDoc(doc, { ...doc, title: 'Other' })).toBe(false);
  });

  it('are changed with an ordinary edit', () => {
    const content = noteContent(doc, 'Untitled');
    const edit = editContent('$page', content, 'Launch');
    expect(edit['m.relates_to']).toEqual({ rel_type: 'm.replace', event_id: '$page' });
    expect(edit['m.new_content']).toBe(content);
    expect(edit.body).toBe('* Launch');
    expect(contentBytes(edit)).toBeGreaterThan(contentBytes(content));
  });

  it('have an excerpt', () => {
    expect(noteExcerpt(doc)).toBe('With Ana To do Book a room Banner & copy Later End');
  });
});
