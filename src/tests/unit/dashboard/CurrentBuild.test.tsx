/**
 * @jest-environment jsdom
 */

import '@testing-library/jest-dom';
import { appConfig } from '@/config/app.config';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CurrentBuild } from '@/app/dashboard/components/CurrentBuild';

jest.mock('@/app/dashboard/components/Table', () => ({
  TableParts: ({ onSelectedComponent }: { onSelectedComponent: (key: string, part: { id: string } | null) => void }) => (
    <>
      <button onClick={() => onSelectedComponent('cpu', { id: 'cpu1' })}>Add CPU</button>
      <button onClick={() => onSelectedComponent('cpu', null)}>Remove CPU</button>
    </>
  )
}));

jest.mock('@/app/dashboard/actions', () => ({
  saveBuildAction: jest.fn(),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    refresh: jest.fn(),
  }),
}));

describe('CurrentBuild', () => {
  test('disables saving when the selection is empty', async () => {
    const user = userEvent.setup();
    render(<CurrentBuild />);
    const save = screen.getByRole('button', { name: 'Save build' });
    expect(save).toBeDisabled();
    await user.click(screen.getByText('Add CPU'));
    expect(save).toBeEnabled();
    await user.click(screen.getByText('Remove CPU'));
    expect(save).toBeDisabled();
  });

  test('opens save build dialog after clicking Save build', async () => {
    render(<CurrentBuild />);
    const buildBtn = screen.getByRole('button', {
      name: 'Save build'
    });

    const closedDialog = screen.queryByRole('dialog', {
      name: appConfig.TEXT.DASHBOARD.SAVE_BUILD_DIALOG.title
    });

    expect(closedDialog).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByText('Add CPU'));
    await user.click(buildBtn);

    const openedDialog = screen.getByRole('dialog');
    expect(openedDialog).toBeInTheDocument();
  });

  test('close save build dialog after clicking dialog Close button', async () => {
    render(<CurrentBuild />);
    const buildBtn = screen.getByRole('button', {
      name: 'Save build'
    });

    const user = userEvent.setup();
    await user.click(screen.getByText('Add CPU'));
    await user.click(buildBtn);

    const openedDialog = screen.getByRole('dialog', {
      name: appConfig.TEXT.DASHBOARD.SAVE_BUILD_DIALOG.title
    });
    const closeBtn = within(openedDialog).getByRole('button', {
      name: 'Close'
    });
    await user.click(closeBtn);
    const closedDialog = screen.queryByRole('dialog', {
      name: appConfig.TEXT.DASHBOARD.SAVE_BUILD_DIALOG.title
    });

    expect(closedDialog).not.toBeInTheDocument();
  });
});