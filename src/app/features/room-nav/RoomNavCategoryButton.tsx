import React from 'react';
import { as, Chip, Icon, Text } from 'folds';
import classNames from 'classnames';
import { Icons } from '../../icons';
import * as css from './styles.css';

export const RoomNavCategoryButton = as<'button', { closed?: boolean }>(
  ({ className, closed, children, ...props }, ref) => (
    <Chip
      className={classNames(css.CategoryButton, className)}
      aria-expanded={!closed}
      variant="Background"
      radii="Pill"
      before={
        <Icon
          className={css.CategoryButtonIcon}
          size="50"
          data-closed={closed}
          src={Icons.ChevronBottom}
        />
      }
      {...props}
      ref={ref}
    >
      <Text size="L400" priority="400" truncate>
        {children}
      </Text>
    </Chip>
  )
);
