import { describe, it, expect, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { useFocusMode } from '../../../app/hooks/useFocusMode';

const press = (key, code) =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, code, altKey: true, shiftKey: true }));
  });

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('the focus mode shortcut', () => {
  it('works on a Mac, where Option changes the letter', () => {
    const { result } = renderHook(() => useFocusMode('dashboard'));

    press('Ï', 'KeyF');

    expect(result.current.showFocusMode).toBe(true);
  });

  it('works on a layout that has F on another key', () => {
    const { result } = renderHook(() => useFocusMode('dashboard'));

    press('F', 'KeyY');

    expect(result.current.showFocusMode).toBe(true);
  });

  it('leaves a text editor alone', () => {
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    editor.tabIndex = 0;
    document.body.append(editor);
    editor.focus();
    const { result } = renderHook(() => useFocusMode('dashboard'));

    press('F', 'KeyF');

    expect(result.current.showFocusMode).toBe(false);
  });
});
