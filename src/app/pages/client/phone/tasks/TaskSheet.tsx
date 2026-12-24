import React, { useCallback, useEffect, useState } from 'react';
import { useAtom } from 'jotai';
import { taskEditorAtom } from '../../../../features/tasks/taskEditorAtom';
import { useTaskEditorTitle } from '../../../../features/tasks/TaskDialog';
import { TaskForm, TaskStep } from '../../../../features/tasks/TaskForm';
import { BottomSheet } from '../chrome';
import { useBackLayer } from '../chrome/useBackLayer';

/** Phones: making or changing a task. Back leaves a choice first, then the sheet. */
export function TaskSheet() {
  const [target, setTarget] = useAtom(taskEditorAtom);
  // Keeps the form while the sheet slides out.
  const [shown, setShown] = useState({ target, opening: 0 });
  const [step, setStep] = useState<TaskStep>('task');
  const title = useTaskEditorTitle(shown.target, step);
  const close = useCallback(() => setTarget(undefined), [setTarget]);
  useEffect(() => {
    if (!target) return;
    setShown(({ opening }) => ({ target, opening: opening + 1 }));
    setStep('task');
  }, [target]);
  useBackLayer(!!target && step !== 'task', () => setStep('task'));
  useBackLayer(!!target && step === 'date', () => setStep('due'));

  return (
    <BottomSheet open={!!target} onClose={close} title={title}>
      {shown.target && (
        <TaskForm
          key={shown.opening}
          target={shown.target}
          step={step}
          onStep={setStep}
          onDone={close}
        />
      )}
    </BottomSheet>
  );
}
