import React, { ReactNode, useRef, useState } from 'react';
import {
  Box,
  Dialog,
  Header,
  Icon,
  IconButton,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Text,
  config,
  toRem,
} from 'folds';
import FocusTrap from 'focus-trap-react';
import { useAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { RiseIn } from '../../styles/Motion.css';
import { TaskEditorTarget, taskEditorAtom } from './taskEditorAtom';
import { TaskForm, TaskStep } from './TaskForm';

/** Where back goes from a step. */
export const stepBefore = (step: TaskStep): TaskStep => (step === 'date' ? 'due' : 'task');

export const useTaskEditorTitle = (target: TaskEditorTarget | undefined, step: TaskStep) => {
  const { t } = useTranslation();
  if (step === 'owner') return t('Tasks.owner');
  if (step === 'due' || step === 'date') return t('Tasks.due_date');
  return target && 'taskId' in target ? t('Tasks.change') : t('Tasks.create');
};

type StepDialogProps = {
  title: string;
  /** Leaves a step, when there is one to leave; Escape does the same. */
  onBack?: () => void;
  onClose: () => void;
  children: ReactNode;
};

/** A dialog whose steps take each other's place. */
export function StepDialog({ title, onBack, onClose, children }: StepDialogProps) {
  const { t } = useTranslation();
  // The trap keeps the options of its first render.
  const back = useRef(onBack);
  back.current = onBack;

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            onDeactivate: onClose,
            clickOutsideDeactivates: true,
            // The button that opened a step goes away with the form.
            fallbackFocus: '[data-step-dialog]',
            escapeDeactivates: (evt) => {
              // The list of a field closes first.
              if (
                evt.target instanceof Element &&
                evt.target.matches('[role=combobox][aria-expanded=true]')
              ) {
                return false;
              }
              evt.stopPropagation();
              if (!back.current) return true;
              back.current();
              return false;
            },
          }}
        >
          <Dialog
            variant="Surface"
            className={RiseIn}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            data-step-dialog
            style={{ width: `min(${toRem(440)}, calc(100vw - 2rem))` }}
          >
            <Header
              style={{
                padding: `0 ${config.space.S200} 0 ${
                  onBack ? config.space.S200 : config.space.S400
                }`,
              }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes" alignItems="Center" gap="100">
                {onBack && (
                  <IconButton size="300" radii="300" aria-label={t('Tasks.back')} onClick={onBack}>
                    <Icon src={Icons.ArrowLeft} />
                  </IconButton>
                )}
                <Text as="h2" size="H4">
                  {title}
                </Text>
              </Box>
              <IconButton
                size="300"
                radii="300"
                aria-label={t('Room.forward.close')}
                onClick={onClose}
              >
                <Icon src={Icons.Cross} />
              </IconButton>
            </Header>
            {children}
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

function OpenTaskDialog({ target, onClose }: { target: TaskEditorTarget; onClose: () => void }) {
  const [step, setStep] = useState<TaskStep>('task');
  const title = useTaskEditorTitle(target, step);
  return (
    <StepDialog
      title={title}
      onBack={step === 'task' ? undefined : () => setStep(stepBefore(step))}
      onClose={onClose}
    >
      <TaskForm target={target} step={step} onStep={setStep} onDone={onClose} />
    </StepDialog>
  );
}

/** Desktop: making or changing a task. */
export function TaskDialog() {
  const [target, setTarget] = useAtom(taskEditorAtom);
  return target ? <OpenTaskDialog target={target} onClose={() => setTarget(undefined)} /> : null;
}
