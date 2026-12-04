import { fireEvent, screen, waitFor } from '@testing-library/react';
import { alertApiRef } from '@backstage/core-plugin-api';
import { renderInTestApp, TestApiProvider } from '@backstage/test-utils';
import { LocalDataSettingsContent } from './LocalDataSettingsContent';
import { registerLocalDataReset } from '../localData/registry';

describe('LocalDataSettingsContent', () => {
  const alertApi = { post: jest.fn() };
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    cleanups.splice(0).forEach(cleanup => cleanup());
    jest.clearAllMocks();
  });

  const renderTab = () =>
    renderInTestApp(
      <TestApiProvider apis={[[alertApiRef, alertApi]]}>
        <LocalDataSettingsContent />
      </TestApiProvider>,
    );

  it('asks for confirmation, runs every action and reports failures', async () => {
    const working = jest.fn();
    cleanups.push(
      registerLocalDataReset({
        id: 'broken',
        title: 'Broken data',
        description: 'Throws on clear',
        order: 1,
        action: () => {
          throw new Error('nope');
        },
      }),
      registerLocalDataReset({
        id: 'working',
        title: 'Working data',
        description: 'Clears fine',
        order: 2,
        action: working,
      }),
    );
    await renderTab();

    fireEvent.click(
      screen.getByRole('button', { name: 'Reset all local data' }),
    );
    expect(working).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByRole('button', { name: 'Reset all' }));

    await waitFor(() =>
      expect(alertApi.post).toHaveBeenCalledWith({
        severity: 'error',
        message: 'Could not clear: Broken data.',
      }),
    );
    expect(working).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('All local data reset.')).not.toBeInTheDocument();
  });

  it('confirms a successful single reset with a toast', async () => {
    const action = jest.fn();
    cleanups.push(
      registerLocalDataReset({
        id: 'one',
        title: 'Some data',
        description: 'Clears fine',
        action,
      }),
    );
    await renderTab();

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(await screen.findByText('Some data cleared.')).toBeInTheDocument();
    expect(action).toHaveBeenCalledTimes(1);
    expect(alertApi.post).not.toHaveBeenCalled();
  });
});
