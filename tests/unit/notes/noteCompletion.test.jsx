/**
 * Only Note Mode ends a focus session. A note opened over the widgets has the
 * pomodoro card under it, which does that itself.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import { NoteEditor } from '../../../app/components/notes/NoteEditor';
import { usePomodoroCompletion } from '../../../app/hooks/usePomodoroCompletion';

vi.mock('../../../app/hooks/usePomodoroCompletion', () => ({ usePomodoroCompletion: vi.fn() }));
vi.mock('../../../app/hooks/useFocusWeather', () => ({ useFocusWeather: () => null }));
vi.mock('../../../app/widgets/notes/LexicalEditor', () => ({ default: () => null }));

const notes = {
  localIdx: 0, localNote: { id: 'n1' }, total: 1, titleLine: 'Title', bodyText: '', wordCount: 0, clearNonce: 0,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('who ends a focus session from a note', () => {
  it('not the note opened over the widgets', () => {
    render(<NoteEditor notes={notes} onExit={() => {}} />);
    expect(usePomodoroCompletion).not.toHaveBeenCalled();
  });

  it('Note Mode does', () => {
    render(<NoteEditor notes={notes} onExit={() => {}} isNoteMode />);
    expect(usePomodoroCompletion).toHaveBeenCalled();
  });
});
