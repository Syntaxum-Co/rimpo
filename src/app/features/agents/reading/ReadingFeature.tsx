import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Calendar } from '../../../components/date-time-choice';
import { useRoomNavigate } from '../../../hooks/useRoomNavigate';
import { ScreenSize, useScreenSizeContext } from '../../../hooks/useScreenSize';
import { afterLayersClose, BottomSheet } from '../../../pages/client/phone/chrome';
import { useBackLayer } from '../../../pages/client/phone/chrome/useBackLayer';
import { calendarDay, dayStartOf } from '../../tasks/taskDates';
import { StepDialog, stepBefore } from '../../tasks/TaskDialog';
import { Mark, PersonFace, TaskForm, TaskStep } from '../../tasks/TaskForm';
import * as taskCss from '../../tasks/TaskForm.css';
import { ConfirmStep } from './ConfirmStep';
import { ProposalsStep } from './ProposalsStep';
import { readingAtom, ReadingTarget } from './readingAtoms';
import { SummaryStep } from './SummaryStep';
import { useChangeDrafts, useReading } from './useReading';
import * as css from './Reading.css';

type Step = 'main' | 'agent' | 'day' | TaskStep;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/** Where back goes from a step. */
const before = (step: Step): Step =>
  step === 'owner' || step === 'due' || step === 'date' ? stepBefore(step) : 'main';

type ReadingBodyProps = {
  target: ReadingTarget;
  step: Step;
  onStep: (step: Step) => void;
  onTitle: (title: string) => void;
  onOpenMessage: (eventId: string) => void;
  onDone: () => void;
};
function ReadingBody({ target, step, onStep, onTitle, onOpenMessage, onDone }: ReadingBodyProps) {
  const { t } = useTranslation();
  const reading = useReading(target);
  const changeDrafts = useChangeDrafts(target);
  const [editing, setEditing] = useState(0);
  const { room } = target;
  const { answer, agent, day } = reading;

  // Every task was created, or none was found: opening it again is a new question.
  const { again } = reading;
  const usedUp = useRef(answer?.kind === 'transcript' && answer.drafts.length === 0);
  useEffect(() => {
    if (usedUp.current) again();
    usedUp.current = false;
  }, [again]);

  const mainTitle = () => {
    if (target.kind === 'missed') return t('Reading.missed_title');
    return answer?.kind === 'transcript' ? t('Reading.tasks_title') : t('Reading.transcript');
  };
  const titles: Record<Step, string> = {
    main: mainTitle(),
    agent: t('Phone.agents.agent'),
    day: t('Reading.meeting_day'),
    task: t('Tasks.change'),
    owner: t('Tasks.owner'),
    due: t('Tasks.due_date'),
    date: t('Tasks.due_date'),
  };
  const title = titles[step];
  useEffect(() => onTitle(title), [title, onTitle]);

  if (step === 'agent') {
    return (
      <div role="radiogroup" aria-label={title}>
        {target.agents.map((each) => {
          const selected = each.matrixUserId === agent.matrixUserId;
          return (
            <button
              key={each.matrixUserId}
              type="button"
              role="radio"
              aria-checked={selected}
              className={taskCss.Row}
              onClick={() => {
                reading.selectAgent(each);
                onStep('main');
              }}
            >
              <PersonFace room={room} person={{ userId: each.matrixUserId, name: each.name }} />
              <span className={taskCss.RowText}>
                <span className={taskCss.RowName}>{each.name}</span>
              </span>
              <Mark on={selected} />
            </button>
          );
        })}
      </div>
    );
  }
  if (step === 'day') {
    return (
      <div className={css.CalendarStep}>
        <Calendar
          value={day ? dayStartOf(day) : undefined}
          min={Date.now() - 2 * YEAR_MS}
          max={Date.now()}
          onPick={(picked) => {
            reading.selectDay(calendarDay(picked.getTime()));
            onStep('main');
          }}
        />
      </div>
    );
  }

  if (answer?.kind === 'transcript' && target.kind === 'transcript') {
    const draft = answer.drafts[editing];
    if (step !== 'main' && draft) {
      return (
        <>
          {step === 'task' && (
            <p className={css.FullPassage} dir="auto">
              {draft.passages.join(' … ')}
            </p>
          )}
          <TaskForm
            target={{
              room,
              draft,
              onDraft: ({ title: words, owner, due }) =>
                changeDrafts((all) =>
                  all.map((other, index) =>
                    index === editing ? { ...other, title: words, owner, due, chosen: true } : other
                  )
                ),
            }}
            step={step}
            onStep={onStep}
            onDone={() => onStep('main')}
          />
        </>
      );
    }
    return (
      <ProposalsStep
        room={room}
        transcript={target.transcript}
        drafts={answer.drafts}
        provider={answer.provider}
        model={answer.model}
        unsourced={answer.unsourced}
        onChange={changeDrafts}
        onEdit={(index) => {
          setEditing(index);
          onStep('task');
        }}
        onDone={onDone}
      />
    );
  }
  if (answer?.kind === 'missed') {
    return (
      <SummaryStep
        room={room}
        summary={answer.summary}
        onOpenMessage={onOpenMessage}
        onAgain={reading.again}
      />
    );
  }
  return (
    <ConfirmStep
      target={target}
      reading={reading}
      onAgent={() => onStep('agent')}
      onDay={() => onStep('day')}
    />
  );
}

/** Holds the sheet, or on the desktop the dialog, that reads for one person. */
export function ReadingFeature() {
  const [target, setTarget] = useAtom(readingAtom);
  const mobile = useScreenSizeContext() === ScreenSize.Mobile;
  const { navigateRoom } = useRoomNavigate();
  // Keeps the content while the sheet slides out.
  const [shown, setShown] = useState({ target, opening: 0 });
  const [step, setStep] = useState<Step>('main');
  const [title, setTitle] = useState('');
  const close = useCallback(() => setTarget(undefined), [setTarget]);

  useEffect(() => {
    if (!target) return;
    setShown(({ opening }) => ({ target, opening: opening + 1 }));
    setStep('main');
  }, [target]);
  const phone = mobile && !!target;
  useBackLayer(phone && step !== 'main', () => setStep('main'));
  useBackLayer(phone && before(step) !== 'main', () => setStep('task'));
  useBackLayer(phone && step === 'date', () => setStep('due'));

  const openMessage = (eventId: string) => {
    if (!shown.target) return;
    const { roomId } = shown.target.room;
    close();
    if (mobile) afterLayersClose(() => navigateRoom(roomId, eventId, { replace: true }));
    else navigateRoom(roomId, eventId);
  };

  const body = shown.target && (
    <ReadingBody
      key={shown.opening}
      target={shown.target}
      step={step}
      onStep={setStep}
      onTitle={setTitle}
      onOpenMessage={openMessage}
      onDone={close}
    />
  );
  if (mobile) {
    return (
      <BottomSheet open={!!target} onClose={close} title={title}>
        {body}
      </BottomSheet>
    );
  }
  if (!target) return null;
  return (
    <StepDialog
      title={title}
      onBack={step === 'main' ? undefined : () => setStep(before(step))}
      onClose={close}
    >
      <div className={css.DialogBody}>{body}</div>
    </StepDialog>
  );
}
