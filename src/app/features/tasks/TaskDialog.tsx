import React, { useState } from 'react';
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

export const useTaskEditorTitle = (target: TaskEditorTarget | undefined, step: TaskStep) => {
  const { t } = useTranslation();
  if (step === 'owner') return t('Tasks.owner');
  if (step === 'due') return t('Tasks.due_date');
  return target && 'taskId' in target ? t('Tasks.change') : t('Tasks.create');
};

function OpenTaskDialog({ target, onClose }: { target: TaskEditorTarget; onClose: () => void }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<TaskStep>('task');
  const title = useTaskEditorTitle(target, step);

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            onDeactivate: onClose,
            clickOutsideDeactivates: true,
            // The button that opened a step goes away with the form.
            fallbackFocus: '[data-task-dialog]',
            escapeDeactivates: (evt) => {
              evt.stopPropagation();
              if (step === 'task') return true;
              setStep('task');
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
            data-task-dialog
            style={{ width: `min(${toRem(440)}, calc(100vw - 2rem))` }}
          >
            <Header
              style={{
                padding: `0 ${config.space.S200} 0 ${
                  step === 'task' ? config.space.S400 : config.space.S200
                }`,
              }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes" alignItems="Center" gap="100">
                {step !== 'task' && (
                  <IconButton
                    size="300"
                    radii="300"
                    aria-label={t('Tasks.back')}
                    onClick={() => setStep('task')}
                  >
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
            <TaskForm target={target} step={step} onStep={setStep} onDone={onClose} />
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

/** Desktop: making or changing a task. */
export function TaskDialog() {
  const [target, setTarget] = useAtom(taskEditorAtom);
  return target ? <OpenTaskDialog target={target} onClose={() => setTarget(undefined)} /> : null;
}
