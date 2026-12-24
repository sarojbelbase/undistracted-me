import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BaseSettingsModal } from '../../../app/widgets/BaseSettingsModal';
import { DialogPages, StepDialog } from '../../../app/components/ui/StepDialog';

const button = (name) => screen.getByRole('button', { name });
const Two = ({ start = '', ...props }) => {
  const [name, setName] = useState(start);
  return (
    <StepDialog
      title="New task"
      subtitle="Add it"
      submit="Add task"
      dirty={name !== start}
      steps={[
        { id: 'what', label: 'What', valid: !!name, content: <input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} /> },
        { id: 'when', label: 'When', hint: 'Optional', content: <input aria-label="Day" /> },
      ]}
      {...props}
    />
  );
};

describe('StepDialog', () => {
  it('goes step by step and saves on the last one', async () => {
    const onSubmit = vi.fn();
    render(<Two onSubmit={onSubmit} onClose={() => {}} />);
    expect(screen.getByLabelText('Name')).toHaveFocus();
    expect(button('Next: When')).toBeDisabled();
    expect(button('Step 2 of 2: When')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Milk' } });
    fireEvent.submit(screen.getByLabelText('Name').closest('form'));
    await waitFor(() => expect(screen.getByLabelText('Day')).toHaveFocus());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Optional')).toBeInTheDocument();

    fireEvent.submit(screen.getByLabelText('Day').closest('form'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    fireEvent.click(button('Back'));
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Milk'));
  });

  it('can save from the first step when the rest is optional', () => {
    const onSubmit = vi.fn();
    render(<Two start="Milk" anytime onSubmit={onSubmit} onClose={() => {}} />);
    fireEvent.submit(screen.getByLabelText('Name').closest('form'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(button('When')).toBeEnabled();
  });

  it('asks before typed text is lost', () => {
    const onClose = vi.fn();
    render(<Two onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Milk' } });
    fireEvent.click(button('Cancel'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(button('Discard'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open with the error, and cannot be closed while saving', () => {
    const onClose = vi.fn();
    const { rerender } = render(<Two start="Milk" anytime busy busyLabel="Saving…" onClose={onClose} />);
    expect(button('Saving…')).toBeDisabled();
    fireEvent.click(button(/close/i));
    expect(onClose).not.toHaveBeenCalled();
    rerender(<Two start="Milk" anytime error="Could not save" onClose={onClose} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save');
  });

  it('has no footer for one page of settings and ends steps with Done', async () => {
    const onClose = vi.fn();
    render(
      <BaseSettingsModal type="clock" title="Clock" onClose={onClose}>
        <DialogPages steps={[{ id: 'a', label: 'Clock', content: 'A' }, { id: 'b', label: 'Cities', content: 'B' }]} />
      </BaseSettingsModal>,
    );
    fireEvent.click(button('Next: Cities'));
    await waitFor(() => button('Done'));
    act(() => button('Done').click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
