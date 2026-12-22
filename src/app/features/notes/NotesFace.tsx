import React from 'react';
import { AvatarFallback, Icon } from 'folds';
import { Icons } from '../../icons';
import * as css from './notes.css';

/** What stands for the notes in an avatar, wherever people and rooms have their picture. */
export function NotesFace() {
  return (
    <AvatarFallback className={css.Face}>
      <Icon className={css.FaceIcon} size="Inherit" src={Icons.Notes} />
    </AvatarFallback>
  );
}
