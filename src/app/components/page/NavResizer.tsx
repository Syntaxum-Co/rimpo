import React, { KeyboardEventHandler, PointerEventHandler, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { clampNavWidth, NAV_WIDTH_MAX, NAV_WIDTH_MIN } from '../../state/navWidth';
import * as css from './style.css';

const KEY_STEP = 16;

type NavResizerProps = {
  /** The chosen width in pixels, if any. */
  width?: number;
  onResize: (width: number | undefined) => void;
};

/**
 * The sidebar's right edge as a handle: drag it, or focus it and use the arrow keys. A double
 * click, or Enter, goes back to the default width.
 */
export function NavResizer({ width, onResize }: NavResizerProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const sidebar = () => ref.current?.parentElement?.getBoundingClientRect();

  const handlePointerDown: PointerEventHandler<HTMLDivElement> = (evt) => {
    if (evt.button !== 0) return;
    evt.preventDefault();
    evt.currentTarget.setPointerCapture(evt.pointerId);
    setDragging(true);
  };
  const handlePointerMove: PointerEventHandler<HTMLDivElement> = (evt) => {
    const left = sidebar()?.left;
    if (dragging && left !== undefined) onResize(clampNavWidth(evt.clientX - left));
  };
  const stopDragging = () => setDragging(false);

  const handleKeyDown: KeyboardEventHandler<HTMLDivElement> = (evt) => {
    const steps: Record<string, number> = { ArrowLeft: -KEY_STEP, ArrowRight: KEY_STEP };
    const step = steps[evt.key];
    const current = sidebar()?.width;
    if (step && current) {
      evt.preventDefault();
      onResize(clampNavWidth(current + step));
    } else if (evt.key === 'Enter') {
      evt.preventDefault();
      onResize(undefined);
    }
  };

  return (
    // A focusable separator is the ARIA pattern for a window splitter.
    /* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex, jsx-a11y/role-supports-aria-props */
    <div
      ref={ref}
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t('Desktop.shell.resize')}
      aria-valuemin={NAV_WIDTH_MIN}
      aria-valuemax={NAV_WIDTH_MAX}
      aria-valuenow={width}
      data-dragging={dragging}
      className={css.NavResizer}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onDoubleClick={() => onResize(undefined)}
      onKeyDown={handleKeyDown}
    />
    /* eslint-enable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex, jsx-a11y/role-supports-aria-props */
  );
}
