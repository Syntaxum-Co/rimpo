import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAtom } from 'jotai';
import { Icons } from '../../../icons';
import { SidebarItem, SidebarItemTooltip, SidebarNavButton } from '../../../components/sidebar';
import { searchModalAtom } from '../../../state/searchModal';

export function SearchTab() {
  const { t } = useTranslation();
  const [opened, setOpen] = useAtom(searchModalAtom);

  const open = () => setOpen(true);

  return (
    <SidebarItem>
      <SidebarItemTooltip tooltip={t('Desktop.nav.search')}>
        {(triggerRef) => (
          <SidebarNavButton
            ref={triggerRef}
            icon={Icons.Search}
            label={t('Desktop.nav.search')}
            active={opened}
            aria-current={undefined}
            aria-haspopup="dialog"
            onClick={open}
          />
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}
