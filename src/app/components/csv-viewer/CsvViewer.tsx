import React, {
  KeyboardEvent,
  MutableRefObject,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import classNames from 'classnames';
import { Box, Button, Icon, IconSrc, Scroll, Spinner, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { useSaveFile } from '../../hooks/useSaveFile';
import { TopAppBar, TopAppBarAction } from '../../pages/client/phone/chrome/TopAppBar';
import { useBackLayer } from '../../pages/client/phone/chrome/useBackLayer';
import { copyToClipboard } from '../../utils/dom';
import { NavActionButton } from '../nav/NavMenuButton';
import { CsvGrid } from './CsvGrid';
import { CsvContent, CsvFault, MAX_CSV_BYTES } from './csv';
import { useCsvContent } from './useCsvContent';
import { CsvCell, useCsvSearch } from './useCsvSearch';
import * as css from './CsvViewer.css';

/** Laying out more text than this at once would freeze a phone. */
const MAX_PLAIN_CHARACTERS = 200_000;

const FAULT_TEXT: Record<CsvFault | 'failed', string> = {
  too_large: 'Room.csv.too_large',
  not_text: 'Room.csv.not_text',
  empty: 'Room.csv.empty',
  failed: 'Room.csv.failed',
};

type ActionProps = { phone: boolean; icon: IconSrc; label: string; onClick: () => void };
function Action({ phone, ...props }: ActionProps) {
  return phone ? <TopAppBarAction {...props} /> : <NavActionButton {...props} />;
}

type Saving = ReturnType<typeof useSaveFile>;

type FaultProps = { fault: CsvFault | 'failed'; saving: Saving; retry?: () => void };
/** Why there is no table, with what to do about it right under. */
function Fault({ fault, saving, retry }: FaultProps) {
  const { t } = useTranslation();
  const again = fault === 'failed';
  return (
    <Box
      className={css.State}
      grow="Yes"
      direction="Column"
      alignItems="Center"
      justifyContent="Center"
      gap="400"
    >
      <Text className={css.StateText} role="alert">
        {t(FAULT_TEXT[fault], { limit: `${MAX_CSV_BYTES / 1_000_000} MB` })}
      </Text>
      {fault !== 'empty' && (
        <Button
          size="500"
          radii="400"
          variant="Primary"
          onClick={again ? retry : saving.save}
          disabled={saving.saving}
          before={saving.saving && <Spinner size="100" variant="Primary" fill="Solid" />}
        >
          <Text size="B400">{t(again ? 'Room.info.retry' : 'Room.media.download')}</Text>
        </Button>
      )}
    </Box>
  );
}

type CsvTableViewProps = {
  name: string;
  content: CsvContent;
  phone: boolean;
  /** The bar, around the search on the desktop and over it on a phone. */
  renderHeader: (search?: ReactNode) => ReactNode;
  closeInnerRef: MutableRefObject<(() => void) | undefined>;
};
/** Search, the table, and under it the whole text of the chosen cell. */
function CsvTableView({ name, content, phone, renderHeader, closeInnerRef }: CsvTableViewProps) {
  const { t, i18n } = useTranslation();
  const [term, setTerm] = useState('');
  const [match, setMatch] = useState(0);
  const [active, setActive] = useState<CsvCell>();
  const searchRef = useRef<HTMLInputElement>(null);
  const matches = useCsvSearch(content.rows, term);
  const count = matches?.cells.length ?? 0;
  const number = (value: number) => value.toLocaleString(i18n.language);

  const closeCell = useCallback(() => setActive(undefined), []);
  useBackLayer(phone && !!active, closeCell);
  useEffect(() => {
    // eslint-disable-next-line no-param-reassign
    closeInnerRef.current = active && closeCell;
    return () => {
      // eslint-disable-next-line no-param-reassign
      closeInnerRef.current = undefined;
    };
  }, [active, closeCell, closeInnerRef]);

  useEffect(() => {
    setMatch(0);
    if (matches?.cells.length) setActive(matches.cells[0]);
  }, [matches]);

  const goTo = (step: number) => {
    if (!matches || !count) return;
    const next = (match + step + count) % count;
    setMatch(next);
    setActive(matches.cells[next]);
  };
  const handleSearchKey = (evt: KeyboardEvent) => {
    if (evt.key !== 'Enter' || evt.nativeEvent.isComposing) return;
    evt.preventDefault();
    goTo(evt.shiftKey ? -1 : 1);
  };

  const { totalRows, totalColumns, rows, columns } = content;
  const total = matches?.more ? `${number(count)}+` : number(count);
  const cellValue = active && (rows[active.row][active.column] ?? '');
  const columnName =
    active &&
    ((active.row > 0 && rows[0][active.column]?.trim()) ||
      t('Room.csv.column', { number: number(active.column + 1) }));

  const searchButton = (icon: IconSrc, label: string, onClick: () => void) => (
    <button
      type="button"
      className={css.SearchButton}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      <Icon size="100" src={icon} />
    </button>
  );
  const search = (
    <div role="search" className={css.SearchField}>
      <Icon size={phone ? '400' : '100'} src={Icons.Search} />
      <input
        ref={searchRef}
        type="search"
        className={css.SearchInput}
        value={term}
        onChange={(evt) => setTerm(evt.currentTarget.value)}
        onKeyDown={handleSearchKey}
        placeholder={t('Room.csv.search')}
        aria-label={t('Room.csv.search')}
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
      />
      <Text as="span" size="T200" role="status" className={css.SearchCount}>
        {matches &&
          (count
            ? t('Room.csv.match', { current: number(match + 1), total })
            : t('Room.csv.no_match'))}
      </Text>
      {count > 1 && (
        <>
          {searchButton(Icons.ChevronTop, t('Room.csv.previous_match'), () => goTo(-1))}
          {searchButton(Icons.ChevronBottom, t('Room.csv.next_match'), () => goTo(1))}
        </>
      )}
      {term &&
        count <= 1 &&
        searchButton(Icons.Cross, t('Room.search.clear'), () => {
          setTerm('');
          searchRef.current?.focus();
        })}
    </div>
  );

  return (
    <>
      {renderHeader(phone ? undefined : search)}
      {phone && <div className={css.PhoneSearch}>{search}</div>}
      {(totalRows > rows.length || totalColumns > columns.length) && (
        <Box className={css.Notice} direction="Column">
          {totalRows > rows.length && (
            <Text size="T200">
              {t('Room.csv.partial_rows', {
                shown: number(rows.length - 1),
                total: number(totalRows - 1),
              })}
            </Text>
          )}
          {totalColumns > columns.length && (
            <Text size="T200">
              {t('Room.csv.partial_columns', {
                shown: number(columns.length),
                total: number(totalColumns),
              })}
            </Text>
          )}
        </Box>
      )}
      <Box grow="Yes" style={{ minHeight: 0 }}>
        <CsvGrid
          table={content}
          label={name}
          phone={phone}
          term={term}
          active={active}
          onActive={setActive}
        />
      </Box>
      {active && (
        <Box className={css.CellBar} direction="Column">
          <Box alignItems="Center" gap="200">
            <Box grow="Yes">
              <Text size="T200" className={css.Muted} truncate>
                {t('Room.csv.cell', { row: number(active.row + 1), column: columnName })}
              </Text>
            </Box>
            <Action
              phone={phone}
              icon={Icons.Cross}
              label={t('Room.csv.close_cell')}
              onClick={closeCell}
            />
          </Box>
          <Text
            className={css.CellText}
            size={phone ? 'T400' : 'T300'}
            dir="auto"
            data-csv-cell-text
          >
            {cellValue?.trim() ? cellValue : t('Room.csv.empty_cell')}
          </Text>
        </Box>
      )}
    </>
  );
}

function CsvTextView({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <>
      {text.length > MAX_PLAIN_CHARACTERS && (
        <Text className={css.Notice} size="T200">
          {t('Room.csv.partial_text')}
        </Text>
      )}
      <Box grow="Yes" style={{ minHeight: 0 }}>
        <div className={classNames(css.GridFrame, css.GridFrameIdle)}>
          <Scroll className={css.Grid} variant="Background" visibility="Hover" tabIndex={0}>
            <Text as="pre" size="T300" className={css.PlainText}>
              {text.slice(0, MAX_PLAIN_CHARACTERS)}
            </Text>
          </Scroll>
        </div>
      </Box>
    </>
  );
}

export type CsvViewerProps = {
  name: string;
  /** Missing when the file is too large to open. */
  file?: Blob;
  /** Gets the file for Download. */
  load: () => Promise<Blob> | Blob;
  requestClose: () => void;
  /** What Escape closes before the viewer, while there is something. */
  closeInnerRef: MutableRefObject<(() => void) | undefined>;
};
export function CsvViewer({ name, file, load, requestClose, closeInnerRef }: CsvViewerProps) {
  const { t, i18n } = useTranslation();
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const [plain, setPlain] = useState(false);
  const [state, retry] = useCsvContent(file);
  const saving = useSaveFile(load, name);
  useBackLayer(phone, requestClose);

  const content = typeof state === 'object' ? state : undefined;
  const count = (key: string, value: number) =>
    t(key, { count: value, number: value.toLocaleString(i18n.language) });
  const size =
    content &&
    `${count('Room.csv.rows', content.totalRows - 1)} · ${count(
      'Room.csv.columns',
      content.totalColumns
    )}`;

  const renderHeader = (search?: ReactNode) => {
    const actions = content && (
      <>
        {plain && (
          <Action
            phone={phone}
            icon={Icons.Copy}
            label={t('Pages.manage.copy_all')}
            onClick={() => copyToClipboard(content.text)}
          />
        )}
        <Action
          phone={phone}
          icon={plain ? Icons.Table : Icons.PlainText}
          label={t(plain ? 'Room.csv.table' : 'Room.csv.plain_text')}
          onClick={() => setPlain(!plain)}
        />
        <Action
          phone={phone}
          icon={Icons.Download}
          label={t('Room.media.download')}
          onClick={saving.save}
        />
      </>
    );
    return (
      <>
        {phone ? (
          <div className={css.PhoneBar}>
            <TopAppBar title={name} subtitle={size} onBack={requestClose} actions={actions} />
          </div>
        ) : (
          <header className={css.DesktopHeader}>
            <Action
              phone={false}
              icon={Icons.ArrowLeft}
              label={t('Phone.common.back')}
              onClick={requestClose}
            />
            <Box grow="Yes" direction="Column" style={{ minWidth: 0 }}>
              <Text as="h2" size="H5" truncate>
                {name}
              </Text>
              <Text size="T200" className={css.Muted} truncate>
                {size}
              </Text>
            </Box>
            {search}
            {actions}
          </header>
        )}
        {saving.failed && (
          <Text className={css.Failure} size="T200" role="alert">
            {t('Room.media.save_failed')}
          </Text>
        )}
      </>
    );
  };

  if (content && !plain) {
    return (
      <div className={css.CsvViewer}>
        <CsvTableView
          name={name}
          content={content}
          phone={phone}
          renderHeader={renderHeader}
          closeInnerRef={closeInnerRef}
        />
      </div>
    );
  }
  return (
    <div className={css.CsvViewer}>
      {renderHeader()}
      {content && <CsvTextView text={content.text} />}
      {state === 'loading' && (
        <Box grow="Yes" alignItems="Center" justifyContent="Center">
          <Spinner variant="Secondary" size="600" />
        </Box>
      )}
      {typeof state === 'string' && state !== 'loading' && (
        <Fault fault={state} saving={saving} retry={retry} />
      )}
    </div>
  );
}
