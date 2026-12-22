import React from 'react';
import { Box, color, Icon, IconSrc, Text } from 'folds';
import { Icons } from '../../icons';
import { SequenceCard } from '../sequence-card';
import { GroupedCard } from '../sequence-card/grouped.css';
import { SettingTile } from '../setting-tile';

export type Choice<T extends string> = {
  value: T;
  title: string;
  description: string;
  icon: IconSrc;
};

type ChoiceCardsProps<T extends string> = {
  label: string;
  choices: Choice<T>[];
  value: T;
  onSelect: (value: T) => void;
  disabled?: boolean;
};

/** One choice of a few, each explained in a line. */
export function ChoiceCards<T extends string>({
  label,
  choices,
  value,
  onSelect,
  disabled,
}: ChoiceCardsProps<T>) {
  return (
    <Box shrink="No" direction="Column" gap="100">
      <Text size="L400">{label}</Text>
      <Box role="radiogroup" aria-label={label} direction="Column" gap="100">
        {choices.map((choice) => (
          <SequenceCard
            key={choice.value}
            className={GroupedCard}
            variant="SurfaceVariant"
            direction="Column"
            as="button"
            type="button"
            role="radio"
            aria-checked={value === choice.value}
            onClick={() => onSelect(choice.value)}
            disabled={disabled}
          >
            <SettingTile
              title={choice.title}
              description={choice.description}
              before={
                <Icon
                  size="200"
                  src={choice.icon}
                  style={value === choice.value ? { color: color.Primary.Main } : undefined}
                />
              }
              after={
                value === choice.value && (
                  <Icon size="200" src={Icons.Check} style={{ color: color.Primary.Main }} />
                )
              }
            />
          </SequenceCard>
        ))}
      </Box>
    </Box>
  );
}
