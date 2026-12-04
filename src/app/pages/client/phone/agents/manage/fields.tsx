import React, { CSSProperties, ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { Icon } from 'folds';
import { Icons } from '../../../../../icons';
import { ListRow } from '../../chrome';
import { useRipple } from '../../chrome/ripple';
import * as css from './manage.css';

/** A titled group of settings, separated from the next by the container band. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={css.section} aria-labelledby={id}>
      <h2 id={id} className={css.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Plain-language problem with the value; replaces the helper while set. */
  error?: string;
  helper?: string;
  placeholder?: string;
  readOnly?: boolean;
  maxLength?: number;
  inputMode?: 'text' | 'numeric' | 'decimal';
  autoFocus?: boolean;
  /** IDs and addresses: no capitals, corrections or suggestions. */
  verbatim?: boolean;
  name?: string;
};

function FieldFrame({
  id,
  label,
  error,
  helper,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  helper?: string;
  children: ReactNode;
}) {
  return (
    <div className={css.field}>
      <label htmlFor={id} className={css.label}>
        {label}
      </label>
      {children}
      {error && (
        <span id={`${id}-note`} className={css.error}>
          {error}
        </span>
      )}
      {!error && helper && (
        <span id={`${id}-note`} className={css.helper}>
          {helper}
        </span>
      )}
    </div>
  );
}

const verbatimProps = {
  autoCapitalize: 'none',
  autoCorrect: 'off',
  autoComplete: 'off',
  spellCheck: false,
} as const;

/** A single-line field: label above, a 56 dp box, helper or error below. */
export function TextField({
  label,
  value,
  onChange,
  onBlur,
  error,
  helper,
  placeholder,
  readOnly,
  maxLength,
  inputMode,
  autoFocus,
  verbatim,
  name,
}: FieldProps) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} error={error} helper={helper}>
      <input
        id={id}
        name={name}
        className={css.input}
        value={value}
        placeholder={placeholder}
        readOnly={readOnly}
        maxLength={maxLength}
        inputMode={inputMode}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- a sheet's only field takes the keyboard.
        autoFocus={autoFocus}
        aria-invalid={!!error}
        aria-describedby={error || helper ? `${id}-note` : undefined}
        enterKeyHint="done"
        {...(verbatim ? verbatimProps : {})}
        onChange={(event) => onChange(event.currentTarget.value)}
        onBlur={onBlur}
      />
    </FieldFrame>
  );
}

/** A multi-line field that grows with its text; there is no resize handle to drag. */
export function MultilineField({
  label,
  value,
  onChange,
  onBlur,
  error,
  helper,
  placeholder,
  maxLength,
  name,
  minRows = 2,
}: Omit<FieldProps, 'readOnly' | 'inputMode' | 'autoFocus' | 'verbatim'> & { minRows?: number }) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.style.height = 'auto';
    const borders = area.offsetHeight - area.clientHeight;
    area.style.height = `${area.scrollHeight + borders}px`;
  }, [value]);

  return (
    <FieldFrame id={id} label={label} error={error} helper={helper}>
      <textarea
        ref={ref}
        id={id}
        name={name}
        rows={minRows}
        className={css.multiline}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-invalid={!!error}
        aria-describedby={error || helper ? `${id}-note` : undefined}
        onChange={(event) => onChange(event.currentTarget.value)}
        onBlur={onBlur}
      />
    </FieldFrame>
  );
}

/** A setting shown as its value; tapping it opens a picker or an edit sheet. */
export function ValueRow({
  title,
  value,
  error,
  onClick,
}: {
  title: string;
  value: string;
  error?: string;
  onClick: () => void;
}) {
  return (
    <ListRow
      height={72}
      title={<span className={css.valueTitle}>{title}</span>}
      subtitle={<span className={error ? css.valueError : css.valueText}>{error ?? value}</span>}
      trailing={<Icon src={Icons.ChevronRight} size="200" />}
      onClick={onClick}
    />
  );
}

/** A row that is a switch: the whole row toggles it. */
export function SwitchRow({
  title,
  subtitle,
  leading,
  checked,
  onChange,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      className={css.switchRow}
      onPointerDown={onPointerDown}
      onClick={() => onChange(!checked)}
    >
      {leading}
      <span className={css.switchText}>
        <span className={css.valueTitle}>{title}</span>
        {subtitle && <span className={css.valueText}>{subtitle}</span>}
      </span>
      <span className={css.switchTrack} aria-hidden />
    </button>
  );
}

/** A slider with its value shown beside the label. */
export function SliderField({
  label,
  value,
  min,
  max,
  step,
  helper,
  error,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  helper?: string;
  error?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const fill = max > min ? ((Math.min(Math.max(value, min), max) - min) / (max - min)) * 100 : 0;
  const shown = value.toFixed(1);
  return (
    <div className={css.field}>
      <div className={css.sliderHead}>
        <label htmlFor={id} className={css.label}>
          {label}
        </label>
        <output htmlFor={id} className={css.sliderValue}>
          {shown}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className={css.slider}
        style={{ '--fill': `${fill}%` } as CSSProperties}
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        aria-invalid={!!error}
        aria-describedby={error || helper ? `${id}-note` : undefined}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      />
      {error && (
        <span id={`${id}-note`} className={css.error}>
          {error}
        </span>
      )}
      {!error && helper && (
        <span id={`${id}-note`} className={css.helper}>
          {helper}
        </span>
      )}
    </div>
  );
}
