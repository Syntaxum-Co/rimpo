import React, {
  CSSProperties,
  FormEvent,
  ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { BottomSheet } from './BottomSheet';
import { ListRow } from './ListRow';
import { TopAppBar } from './TopAppBar';
import { useRipple } from './ripple';
import { useFieldInView } from './useFieldInView';
import { rippleHost, sheetActionButton } from './chrome.css';
import * as css from './forms.css';

/** A pushed screen holding a form or a settings list: the app bar on top, the body scrolls. */
export function FormScreen({
  title,
  onBack,
  actions,
  children,
  ...rest
}: {
  title: string;
  onBack: () => void;
  actions?: ReactNode;
  children: ReactNode;
  [data: `data-${string}`]: string | boolean | undefined;
}) {
  const body = useRef<HTMLDivElement>(null);
  useFieldInView(body);
  return (
    <div className={css.screen} {...rest}>
      <TopAppBar title={title} onBack={onBack} actions={actions} />
      <div ref={body} className={css.body}>
        {children}
      </div>
    </div>
  );
}

/** A group of settings, separated from the next by the container band; mint title on top. */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={css.section} aria-labelledby={title ? id : undefined}>
      {title && (
        <h2 id={id} className={css.sectionTitle}>
          {title}
        </h2>
      )}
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
  type?: 'text' | 'password';
  autoComplete?: string;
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
  type = 'text',
  autoComplete,
}: FieldProps) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} error={error} helper={helper}>
      <input
        id={id}
        name={name}
        type={type}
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
        {...(autoComplete ? { autoComplete } : {})}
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
}: Omit<FieldProps, 'readOnly' | 'inputMode' | 'autoFocus' | 'verbatim' | 'type'> & {
  minRows?: number;
}) {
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
  leading,
  trailing,
  onClick,
}: {
  title: ReactNode;
  value: ReactNode;
  error?: string;
  leading?: ReactNode;
  /** Replaces the chevron (non-interactive content only). */
  trailing?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <ListRow
      height={72}
      leading={leading}
      title={<span className={css.valueTitle}>{title}</span>}
      subtitle={<span className={error ? css.valueError : css.valueText}>{error ?? value}</span>}
      trailing={
        trailing ??
        (onClick && (
          <span className={css.chevron}>
            <Icon src={Icons.ChevronRight} size="200" />
          </span>
        ))
      }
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
  disabled,
  onChange,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  checked: boolean;
  /** Stays focusable and announced, but the switch does not move. */
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      className={classNames(css.switchRow, rippleHost)}
      onPointerDown={disabled ? undefined : onPointerDown}
      onClick={() => !disabled && onChange(!checked)}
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

function RadioOption({
  label,
  description,
  checked,
  onSelect,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onSelect: () => void;
}) {
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      role="radio"
      aria-checked={checked}
      className={classNames(css.radioRow, rippleHost)}
      onPointerDown={onPointerDown}
      onClick={onSelect}
    >
      <span className={css.radioText}>
        <span className={css.valueTitle}>{label}</span>
        {description && <span className={css.valueText}>{description}</span>}
      </span>
      <span className={css.radioMark} aria-hidden />
    </button>
  );
}

export type PickerOption<T extends string> = { value: T; label: string; description?: string };

/** A radio sheet: picking an option applies it and closes the sheet. */
export function PickerSheet<T extends string>({
  open,
  title,
  options,
  selected,
  onSelect,
  onClose,
  before,
  children,
}: {
  open: boolean;
  title: string;
  options: PickerOption<T>[];
  selected?: T;
  onSelect: (value: T) => void;
  onClose: () => void;
  /** Above the choices, such as a search among them. */
  before?: ReactNode;
  /** More actions under the choices (e.g. "Remove keyword"). */
  children?: ReactNode;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      {before}
      <div role="radiogroup" aria-label={title}>
        {options.map((option) => (
          <RadioOption
            key={option.value}
            label={option.label}
            description={option.description}
            checked={option.value === selected}
            onSelect={() => onSelect(option.value)}
          />
        ))}
      </div>
      {children}
    </BottomSheet>
  );
}

/**
 * A question before an action: a sentence, an optional note, Cancel and the action. While
 * `busy` the action stays focusable but inert, and Cancel or back does not close the sheet.
 */
export function ConfirmSheet({
  open,
  title,
  text,
  note,
  error,
  action,
  busyAction,
  critical,
  busy,
  actionDisabled,
  cancelLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  text?: ReactNode;
  /** Shown under the sentence, e.g. a warning line. */
  note?: ReactNode;
  error?: string;
  action: string;
  busyAction?: string;
  critical?: boolean;
  busy?: boolean;
  /** The action can't run now, but the sheet still closes (unlike `busy`). */
  actionDisabled?: boolean;
  cancelLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <BottomSheet open={open} onClose={close} title={title}>
      <div className={css.confirm}>
        {text && <span>{text}</span>}
        {note}
        {error && (
          <span role="alert" className={css.critical}>
            {error}
          </span>
        )}
        <div className={css.confirmActions}>
          <button type="button" className={sheetActionButton} onClick={close}>
            {cancelLabel ?? t('Phone.common.cancel')}
          </button>
          <button
            type="button"
            className={critical ? css.criticalButton : sheetActionButton}
            aria-disabled={busy || actionDisabled || undefined}
            onClick={() => !busy && !actionDisabled && onConfirm()}
          >
            {busy && busyAction ? busyAction : action}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

/** A warning line: icon and text in the warning color, never a filled block. */
export function WarningNote({ children }: { children: ReactNode }) {
  return (
    <span className={css.warningNote}>
      <span className={css.warningNoteIcon}>
        <Icon src={Icons.Warning} size="100" aria-hidden />
      </span>
      <span>{children}</span>
    </span>
  );
}

/**
 * A sheet with one field, Cancel and Done. Each opening starts from `initial`; `error` shows
 * under the field and keeps the sheet open.
 */
export function TextEditSheet({
  open,
  title,
  label,
  initial,
  helper,
  error,
  numeric,
  verbatim,
  maxLength,
  type,
  autoComplete,
  doneLabel,
  busyLabel,
  busy,
  children,
  onDone,
  onClose,
}: {
  open: boolean;
  title: string;
  /** The field's label; defaults to the title. */
  label?: string;
  initial: string;
  helper?: string;
  error?: string;
  numeric?: boolean;
  verbatim?: boolean;
  maxLength?: number;
  type?: 'text' | 'password';
  autoComplete?: string;
  doneLabel?: string;
  busyLabel?: string;
  busy?: boolean;
  /** A sentence above the field (e.g. why a password is asked). */
  children?: ReactNode;
  onDone: (value: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initial);
  const [shownFor, setShownFor] = useState(open);
  // Each opening starts from the current value, and closing (by Cancel, back or a finished
  // save) drops what was typed, so a password never outlives its sheet.
  if (open !== shownFor) {
    setShownFor(open);
    setValue(open ? initial : '');
  }
  const close = () => {
    if (!busy) onClose();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) onDone(value);
  };
  return (
    <BottomSheet open={open} onClose={close} title={title}>
      <form className={css.sheetForm} onSubmit={submit}>
        {children && <p className={css.sheetText}>{children}</p>}
        <TextField
          label={label ?? title}
          value={value}
          onChange={setValue}
          helper={helper}
          error={error}
          type={type}
          autoComplete={autoComplete}
          inputMode={numeric ? 'numeric' : 'text'}
          maxLength={maxLength}
          verbatim={verbatim}
          autoFocus
        />
        <div className={css.sheetActions}>
          <button type="button" className={sheetActionButton} onClick={close}>
            {t('Phone.common.cancel')}
          </button>
          <button type="submit" className={sheetActionButton} aria-disabled={busy || undefined}>
            {busy && busyLabel ? busyLabel : doneLabel ?? t('Phone.common.done')}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
