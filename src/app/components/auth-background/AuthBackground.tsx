import React, {
  CSSProperties,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import classNames from 'classnames';
import * as css from './AuthBackground.css';

const { CELL_SIZE } = css;

/** Ambient animation timings, in milliseconds. */
const SPAWN_INTERVAL = 650;
const FADE_DURATION = 2400;
const HOLD_MIN = 2600;
const HOLD_MAX = 4400;
const MAX_LIVE_CELLS = 8;
const STATIC_CELLS = 6;

/** Pulse wave timings. */
const PULSE_RADIUS = 4;
const PULSE_RING_DELAY = 40;
const PULSE_HOLD = 600;
const PULSE_FADE = 450;

export type AuthBackgroundHandle = {
  /**
   * Lights the cells around `around` (an element's bounding box, or the
   * centre of the background when omitted) ring by ring, outwards.
   */
  pulse: (around?: DOMRect) => void;
};

/** Fractions (0–1) of the background where ambient cells may appear. */
export type CellArea = { top: number; left: number; width: number; height: number };

export type AuthBackgroundProps = {
  className?: string;
  style?: CSSProperties;
  /** Solid fill behind the grid; omit for a transparent background. */
  background?: string;
  lineColor?: string;
  cellColor?: string;
  /** CSS mask image applied to the grid and its cells. */
  mask?: string;
  cellArea?: CellArea;
};

const DEFAULT_LINE = 'rgba(232, 239, 236, 0.055)';
const DEFAULT_CELL = 'rgba(138, 211, 184, 0.14)';
export const DEFAULT_MASK = 'radial-gradient(ellipse at 50% 45%, #000 15%, transparent 72%)';
const FULL_AREA: CellArea = { top: 0, left: 0, width: 1, height: 1 };

const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const randomInt = (min: number, max: number) => Math.floor(min + Math.random() * (max - min + 1));

/**
 * A decorative, slowly breathing grid. Plain divs and CSS transitions: one
 * timer spawns a cell at a time, and each cell removes itself once faded out.
 */
export const AuthBackground = forwardRef<AuthBackgroundHandle, AuthBackgroundProps>(
  (
    {
      className,
      style,
      background,
      lineColor = DEFAULT_LINE,
      cellColor = DEFAULT_CELL,
      mask = DEFAULT_MASK,
      cellArea = FULL_AREA,
    },
    ref
  ) => {
    const rootRef = useRef<HTMLDivElement>(null);
    const cellsRef = useRef<HTMLDivElement>(null);
    const sizeRef = useRef({ cols: 0, rows: 0 });
    const liveRef = useRef(new Set<string>());
    const timersRef = useRef(new Set<number>());
    const areaRef = useRef(cellArea);
    areaRef.current = cellArea;
    const colorRef = useRef(cellColor);
    colorRef.current = cellColor;

    const later = useCallback((fn: () => void, delay: number) => {
      const id = window.setTimeout(() => {
        timersRef.current.delete(id);
        fn();
      }, delay);
      timersRef.current.add(id);
    }, []);

    const createCell = useCallback(
      (col: number, row: number, fade: number): HTMLDivElement | undefined => {
        const container = cellsRef.current;
        if (!container) return undefined;
        const cell = document.createElement('div');
        cell.className = css.Cell;
        cell.style.left = `${col * CELL_SIZE + 1}px`;
        cell.style.top = `${row * CELL_SIZE + 1}px`;
        cell.style.backgroundColor = colorRef.current;
        cell.style.transitionDuration = `${fade}ms`;
        container.appendChild(cell);
        return cell;
      },
      []
    );

    const randomCell = useCallback((): [number, number] | undefined => {
      const { cols, rows } = sizeRef.current;
      const area = areaRef.current;
      const minCol = Math.floor(cols * area.left);
      const maxCol = Math.max(minCol, Math.ceil(cols * (area.left + area.width)) - 1);
      const minRow = Math.floor(rows * area.top);
      const maxRow = Math.max(minRow, Math.ceil(rows * (area.top + area.height)) - 1);
      if (cols === 0 || rows === 0) return undefined;
      return [randomInt(minCol, maxCol), randomInt(minRow, maxRow)];
    }, []);

    const spawn = useCallback(() => {
      if (liveRef.current.size >= MAX_LIVE_CELLS) return;
      const pos = randomCell();
      if (!pos) return;
      const key = pos.join(':');
      if (liveRef.current.has(key)) return;
      const cell = createCell(pos[0], pos[1], FADE_DURATION);
      if (!cell) return;
      liveRef.current.add(key);
      // Let the browser paint opacity 0 before fading in.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          cell.style.opacity = '1';
        });
      });
      later(() => {
        cell.style.opacity = '0';
        later(() => {
          cell.remove();
          liveRef.current.delete(key);
        }, FADE_DURATION);
      }, FADE_DURATION + randomInt(HOLD_MIN, HOLD_MAX));
    }, [createCell, randomCell, later]);

    // Keep the grid size current.
    useEffect(() => {
      const root = rootRef.current;
      if (!root) return undefined;
      const measure = () => {
        sizeRef.current = {
          cols: Math.ceil(root.clientWidth / CELL_SIZE),
          rows: Math.ceil(root.clientHeight / CELL_SIZE),
        };
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(root);
      return () => observer.disconnect();
    }, []);

    // Ambient animation, or a still pattern when motion is reduced.
    useEffect(() => {
      const timers = timersRef.current;
      const live = liveRef.current;
      const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      let interval: number | undefined;

      const clearCells = () => {
        timers.forEach((id) => window.clearTimeout(id));
        timers.clear();
        live.clear();
        cellsRef.current?.replaceChildren();
      };
      const stop = () => {
        if (interval !== undefined) window.clearInterval(interval);
        interval = undefined;
      };
      const start = () => {
        stop();
        clearCells();
        if (prefersReducedMotion()) {
          for (let i = 0; i < STATIC_CELLS * 3 && live.size < STATIC_CELLS; i += 1) {
            const pos = randomCell();
            if (pos && !live.has(pos.join(':'))) {
              const cell = createCell(pos[0], pos[1], 0);
              if (cell) {
                cell.style.opacity = '1';
                live.add(pos.join(':'));
              }
            }
          }
          return;
        }
        if (document.visibilityState === 'hidden') return;
        spawn();
        interval = window.setInterval(spawn, SPAWN_INTERVAL);
      };
      const handleVisibility = () => {
        if (prefersReducedMotion()) return;
        if (document.visibilityState === 'hidden') stop();
        else if (interval === undefined) {
          spawn();
          interval = window.setInterval(spawn, SPAWN_INTERVAL);
        }
      };

      // Wait a frame so the first measurement is in place.
      const frame = requestAnimationFrame(start);
      document.addEventListener('visibilitychange', handleVisibility);
      motionQuery?.addEventListener('change', start);
      return () => {
        cancelAnimationFrame(frame);
        stop();
        clearCells();
        document.removeEventListener('visibilitychange', handleVisibility);
        motionQuery?.removeEventListener('change', start);
      };
    }, [spawn, randomCell, createCell]);

    useImperativeHandle(
      ref,
      () => ({
        pulse: (around?: DOMRect) => {
          const root = rootRef.current;
          if (!root || prefersReducedMotion()) return;
          const { cols, rows } = sizeRef.current;
          const origin = root.getBoundingClientRect();
          const box = around ?? {
            left: origin.left + origin.width / 2,
            right: origin.left + origin.width / 2,
            top: origin.top + origin.height / 2,
            bottom: origin.top + origin.height / 2,
          };
          // The box in grid cells, relative to the background.
          const c0 = Math.floor((box.left - origin.left) / CELL_SIZE);
          const c1 = Math.floor((box.right - origin.left) / CELL_SIZE);
          const r0 = Math.floor((box.top - origin.top) / CELL_SIZE);
          const r1 = Math.floor((box.bottom - origin.top) / CELL_SIZE);

          const cells: HTMLDivElement[] = [];
          for (
            let col = Math.max(0, c0 - PULSE_RADIUS);
            col <= Math.min(cols - 1, c1 + PULSE_RADIUS);
            col += 1
          ) {
            for (
              let row = Math.max(0, r0 - PULSE_RADIUS);
              row <= Math.min(rows - 1, r1 + PULSE_RADIUS);
              row += 1
            ) {
              // Distance in rings from the box edge; cells under the box are ring 0.
              const ring = Math.max(c0 - col, col - c1, r0 - row, row - r1, 0);
              const cell = createCell(col, row, PULSE_FADE);
              if (cell) {
                cells.push(cell);
                later(() => {
                  cell.style.opacity = '1';
                }, 16 + ring * PULSE_RING_DELAY);
              }
            }
          }
          const lastRingAt = 16 + PULSE_RADIUS * PULSE_RING_DELAY + PULSE_FADE;
          later(() => {
            cells.forEach((cell) => {
              // eslint-disable-next-line no-param-reassign
              cell.style.opacity = '0';
            });
            later(() => cells.forEach((cell) => cell.remove()), PULSE_FADE);
          }, lastRingAt + PULSE_HOLD);
        },
      }),
      [createCell, later]
    );

    const gridStyle: CSSProperties = {
      backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
      backgroundSize: `${CELL_SIZE}px ${CELL_SIZE}px`,
    };
    const maskStyle: CSSProperties = { maskImage: mask, WebkitMaskImage: mask };

    return (
      <div
        ref={rootRef}
        className={classNames(css.Root, className)}
        style={{ backgroundColor: background, ...style }}
        aria-hidden="true"
      >
        <div className={css.Masked} style={maskStyle}>
          <div ref={cellsRef} className={css.Masked} />
          <div className={css.Grid} style={gridStyle} />
        </div>
      </div>
    );
  }
);
