/** @jest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';
import { BuildCard } from '@/app/dashboard/builds/BuildCard';
import type { SavedBuild } from '@/app/dashboard/builds/data';

function card(id: string, access: SavedBuild['analysisAccess'] = 'allowed') {
  const build = {
    id, name: id, createdAt: new Date(), parts: [], checks: [], total: null,
    owned: false, author: 'Author', isPublic: true, canCopy: access !== 'guest',
    analysisAccess: access,
  };
  return <BuildCard build={build} explore expanded pending={false} toggle={jest.fn()} act={jest.fn()} />;
}

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

it('only analyzes the clicked build and prevents duplicate requests', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true, json: async () => ({ success: true, result: { score: 95 } }),
  });
  render(<>{card('first')}{card('second')}</>);
  expect(global.fetch).not.toHaveBeenCalled();
  const button = screen.getAllByRole('button', { name: 'Analyze Build' })[1];
  fireEvent.click(button);
  expect(button.textContent).toBe('Analyzing...');
  fireEvent.click(button);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch).toHaveBeenCalledWith('/api/ai/build-analysis',
    expect.objectContaining({ body: JSON.stringify({ buildId: 'second' }) }));
  await screen.findByText('Analyze Again');
  screen.getByText('Analyze Build');
  screen.getByText(/"score": 95/);
});

it('hides the action when disabled on the server', () => {
  render(card('public', null));
  expect(screen.queryByText('Analyze Build')).toBeNull();
});

it('disables guest analysis and describes the login requirement', () => {
  global.fetch = jest.fn();
  render(card('public', 'guest'));
  fireEvent.click(screen.getByRole('button', { name: 'Analyze Build' }));
  expect(global.fetch).not.toHaveBeenCalled();
  expect(screen.getByRole('group', { name: 'Analyze Build' }).getAttribute('aria-describedby')).toBe(
    screen.getByText('Log in to analyze this build.').id,
  );
});

it('shows a safe retry message on failure', async () => {
  global.fetch = jest.fn().mockRejectedValue(new Error('internal'));
  render(card('first'));
  fireEvent.click(screen.getByText('Analyze Build'));
  expect((await screen.findByRole('alert')).textContent).toBe('Could not analyze this build. Please try again.');
  screen.getByText('Analyze Build');
});
