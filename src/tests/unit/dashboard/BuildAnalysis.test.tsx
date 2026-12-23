/** @jest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';
import { BuildCard } from '@/app/dashboard/builds/BuildCard';
import type { SavedBuild } from '@/app/dashboard/builds/data';

const result = {
  analysis: {
    summary: 'Потрібні додаткові компоненти.', overallScore: 65, confidence: 'medium',
    performance: { gaming: 95, productivity: 80, upgradePotential: 45 },
    estimatedPowerConsumption: null, strengths: ['Потужний процесор'],
    recommendations: [
      { priority: 'low', component: 'OTHER', message: 'Перевірте бюджет' },
      { priority: 'high', component: 'CPU', message: 'Перевірте сокет' },
    ],
    missingInformation: ['RAM', 'Материнська плата', 'Частота RAM'],
  },
  validation: { missingCategories: ['ram', 'motherboard'] },
  model: 'test-model', durationMs: 2190, usage: { totalTokens: 2589 },
};

function card(id: string, access: SavedBuild['analysisAccess'] = 'allowed', parts: SavedBuild['parts'] = []) {
  const build = {
    id, name: id, createdAt: new Date(), parts, checks: [], total: null,
    owned: false, author: 'Author', isPublic: true, canCopy: access !== 'guest',
    analysisAccess: access,
  };
  return <BuildCard build={build} explore expanded pending={false} toggle={jest.fn()} act={jest.fn()} />;
}

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

it('only analyzes the clicked build and prevents duplicate requests', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true, json: async () => ({ success: true, result }),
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
  screen.getByText('6 of 8 components');
  screen.getByText('95/100');
  screen.getByText('Частота RAM');
  screen.getByText('RAM');
  expect(screen.queryByText('Материнська плата')).toBeNull();
  screen.getByText('test-model · 2.19 s · 2,589 tokens');
  expect(screen.getByText('High').compareDocumentPosition(screen.getByText('Low'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(result.analysis.recommendations[0].priority).toBe('low');
  const toggle = screen.getByRole('button', { name: /AI Build Analysis/ });
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(toggle);
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

it('omits empty sections and clears a report when parts change', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true, json: async () => ({ success: true, result: {
      analysis: { ...result.analysis, missingInformation: [] },
      validation: { missingCategories: [] },
    } }),
  });
  const { rerender, container } = render(card('first'));
  fireEvent.click(screen.getByText('Analyze Build'));
  await screen.findByText('Build Assessment');
  expect(screen.queryByText(/Missing Components|Missing Information/)).toBeNull();
  expect(container.querySelector('footer, pre')).toBeNull();
  rerender(card('first', 'allowed', [{ id: 'new', name: 'Processor', category: 'cpu', price: 100 }]));
  expect(screen.queryByText('AI Build Analysis')).toBeNull();
  screen.getByText('Analyze Build');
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
