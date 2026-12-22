import { useEffect, useState } from 'react';

export type CsvCell = { row: number; column: number };
export type CsvMatches = { cells: CsvCell[]; more: boolean };

/** More matches than this are not counted. */
const MAX_MATCHES = 1000;
const CELLS_PER_SLICE = 50_000;
const TYPING_MS = 200;

export const cellMatches = (value: string | undefined, term: string): boolean =>
  !!term && !!value && value.toLowerCase().includes(term.toLowerCase());

/** The cells that have `term`, by row. Works in slices, so typing stays smooth. */
export const useCsvSearch = (rows: string[][], term: string): CsvMatches | undefined => {
  const [matches, setMatches] = useState<CsvMatches>();

  useEffect(() => {
    setMatches(undefined);
    if (!term) return undefined;
    const cells: CsvCell[] = [];
    let row = 0;
    let timer: number;
    const slice = () => {
      let seen = 0;
      while (row < rows.length && seen < CELLS_PER_SLICE) {
        for (let column = 0; column < rows[row].length; column += 1) {
          if (cellMatches(rows[row][column], term)) {
            if (cells.length === MAX_MATCHES) {
              setMatches({ cells, more: true });
              return;
            }
            cells.push({ row, column });
          }
        }
        seen += rows[row].length;
        row += 1;
      }
      if (row < rows.length) timer = window.setTimeout(slice, 0);
      else setMatches({ cells, more: false });
    };
    timer = window.setTimeout(slice, TYPING_MS);
    return () => window.clearTimeout(timer);
  }, [rows, term]);

  return matches;
};
