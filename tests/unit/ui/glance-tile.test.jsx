import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GlanceTile } from '../../../app/components/ui/GlanceTile.jsx';

describe('GlanceTile', () => {
  it('shows the value, label and sub line', () => {
    render(<GlanceTile value="4" label="tasks" sub="next: Pay rent" />);
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('tasks')).toBeTruthy();
    expect(screen.getByText('next: Pay rent')).toBeTruthy();
  });
  it('is a button that fires onClick when given a handler', () => {
    const onClick = vi.fn();
    render(<GlanceTile value="4" label="tasks" onClick={onClick} ariaLabel="Open tasks" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open tasks' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it('is not a button without a handler', () => {
    render(<GlanceTile value="4" label="tasks" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('marks the row layout for strips', () => {
    const { container } = render(<GlanceTile value="4" label="tasks" row />);
    expect(container.firstChild.className).toContain('um-glance--row');
  });

  describe('strip word budget', () => {
    const vars = (ui) => {
      const { container } = render(ui);
      const { style } = container.firstChild;
      return { lw: style.getPropertyValue('--lw'), sw: style.getPropertyValue('--sw') };
    };

    it('hands a strip the longest label word and the longest sub word', () => {
      expect(vars(<GlanceTile row value="95%" label="Day progress" sub="Kathmandu" />)).toEqual({ lw: '8', sw: '9' });
    });
    it('reads the words of a label wrapped in an element', () => {
      const label = <span style={{ textTransform: 'capitalize' }}>partly cloudy</span>;
      expect(vars(<GlanceTile row value="18°" label={label} />).lw).toBe('6');
    });
    it('caps the words so one long word cannot starve the number', () => {
      expect(vars(<GlanceTile row value="4" label="internationalization" sub="internationalization" />)).toEqual({ lw: '10', sw: '9' });
    });
    it('counts nothing for a line that is not there', () => {
      expect(vars(<GlanceTile row value="4" label="tasks" />)).toEqual({ lw: '5', sw: '0' });
    });
    it('leaves a 1x1 tile alone', () => {
      expect(vars(<GlanceTile value="4" label="tasks" sub="next" />)).toEqual({ lw: '', sw: '' });
    });
  });
});
