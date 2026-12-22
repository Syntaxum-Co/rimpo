import React, { ReactNode, useState } from 'react';
import { Box, Button, color, Icon, IconSrc, Input, Spinner, Switch, Text, TextArea } from 'folds';
import { MatrixError } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { ErrorCode } from '../../cs-errorcode';
import { Icons } from '../../icons';
import { FadeIn } from '../../styles/Motion.css';
import { millisecondsToMinutes } from '../../utils/common';
import { SequenceCard } from '../sequence-card';
import { GroupedCard } from '../sequence-card/grouped.css';
import { SettingTile } from '../setting-tile';

/** The parts the create room and create space forms share, in the order both show them. */

export function NameAndTopic({ icon, disabled }: { icon: IconSrc; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <Box shrink="No" direction="Column" gap="100">
        <Text as="label" htmlFor="create-name" size="L400">
          {t('Phone.create.name')}
        </Text>
        <Input
          id="create-name"
          required
          before={<Icon size="100" src={icon} />}
          name="nameInput"
          autoFocus
          size="500"
          variant="SurfaceVariant"
          radii="400"
          autoComplete="off"
          disabled={disabled}
        />
      </Box>
      <Box shrink="No" direction="Column" gap="100">
        <Text as="label" htmlFor="create-topic" size="L400">
          {t('Pages.create.topic_optional')}
        </Text>
        <TextArea
          id="create-topic"
          name="topicTextAria"
          resize="None"
          size="500"
          variant="SurfaceVariant"
          radii="400"
          disabled={disabled}
        />
      </Box>
    </>
  );
}

export function SwitchCard({
  title,
  description,
  value,
  onChange,
  disabled,
}: {
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <SequenceCard className={GroupedCard} variant="SurfaceVariant" direction="Column">
      <SettingTile
        title={title}
        description={description}
        after={
          <Switch
            variant="Primary"
            aria-label={title}
            value={value}
            onChange={onChange}
            disabled={disabled}
          />
        }
      />
    </SequenceCard>
  );
}

/** What few people change, out of the way until asked for. */
export function AdvancedOptions({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Box shrink="No" direction="Column" gap="200">
      <Box>
        <Button
          type="button"
          size="300"
          variant="Primary"
          fill="None"
          radii="300"
          aria-expanded={open}
          before={<Icon size="100" src={open ? Icons.ChevronBottom : Icons.ChevronRight} />}
          onClick={() => setOpen(!open)}
        >
          <Text size="B300">{t('Pages.create.advanced')}</Text>
        </Button>
      </Box>
      {open && (
        <Box className={FadeIn} direction="Column" gap="100">
          {children}
        </Box>
      )}
    </Box>
  );
}

export function CreateSubmit({
  action,
  busy,
  error,
}: {
  action: string;
  busy: boolean;
  error?: Error | MatrixError;
}) {
  const { t } = useTranslation();
  const limited = error instanceof MatrixError && error.name === ErrorCode.M_LIMIT_EXCEEDED;
  const minutes = limited
    ? millisecondsToMinutes((error.data.retry_after_ms as number | undefined) ?? 0)
    : 0;
  return (
    <Box shrink="No" direction="Column" gap="200">
      {error && (
        <Text role="alert" size="T300" style={{ color: color.Critical.Main }}>
          {limited ? t('Pages.create.error_limited', { count: Number(minutes) }) : error.message}
        </Text>
      )}
      <Button
        type="submit"
        size="500"
        variant="Primary"
        radii="400"
        disabled={busy}
        before={busy && <Spinner variant="Primary" fill="Solid" size="200" />}
      >
        <Text size="B500">{busy ? t('Phone.create.creating') : action}</Text>
      </Button>
    </Box>
  );
}
