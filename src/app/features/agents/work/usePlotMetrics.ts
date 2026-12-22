import { RefObject, useLayoutEffect, useState } from 'react';

export type PlotMetrics = {
  /** The width the plot has, in pixels. */
  width: number;
  /** The size of the plot's text, which follows the reader's text size. */
  fontSize: number;
  /** The width of a text in the plot's font. */
  measure: (text: string) => number;
};

let context: CanvasRenderingContext2D | null | undefined;

/** Measures the element before the first paint and whenever it changes width. */
export const usePlotMetrics = (ref: RefObject<HTMLElement>): PlotMetrics | undefined => {
  const [metrics, setMetrics] = useState<PlotMetrics>();

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const read = () => {
      const width = element.clientWidth;
      const { fontSize, fontFamily } = window.getComputedStyle(element);
      const size = parseFloat(fontSize);
      setMetrics((last) => {
        if (last && last.width === width && last.fontSize === size) return last;
        context ??= document.createElement('canvas').getContext('2d');
        return {
          width,
          fontSize: size,
          measure: (text) => {
            if (!context) return text.length * size * 0.6;
            // Medium weight: a little wider than what is drawn, whatever the theme's weight.
            context.font = `500 ${size}px ${fontFamily}`;
            return Math.ceil(context.measureText(text).width);
          },
        };
      });
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return metrics;
};
