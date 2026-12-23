/** "Sync now" says so when Drive could not be read, instead of "Nothing new to sync". */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Data } from '../../../app/components/settings/Data';

const engine = vi.hoisted(() => ({
  getSyncStatus: () => ({ available: true, enabled: true, connected: true, pendingConflict: null }),
  onSyncChange: () => () => {},
  forceSync: vi.fn(),
}));

vi.mock('../../../app/utilities/syncEngineFacade', () => ({ default: engine }));
vi.mock('../../../app/utilities/syncTransport', () => ({ default: { isConnected: () => true } }));

describe('Sync now', () => {
  it('reports a failed read', async () => {
    engine.forceSync.mockResolvedValue({ changed: false, status: 'error', reason: 'error', error: 'x' });
    render(<Data />);
    fireEvent.click(screen.getByRole('button', { name: /sync now/i }));
    expect(await screen.findByText('Could not reach Google Drive. Try again.')).toBeTruthy();
    expect(screen.queryByText('Nothing new to sync')).toBeNull();
  });
});
