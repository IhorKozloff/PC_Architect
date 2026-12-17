import { GET } from '@/app/api/test/route';
import { generateGeminiContent, generateGeminiStructuredContent } from '@/app/api/providers/gemini/client';

jest.mock('@/app/api/providers/gemini/client', () => ({
  generateGeminiContent: jest.fn(),
  generateGeminiStructuredContent: jest.fn()
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it.each([
  ['production', '', 'localhost'],
  ['development', 'preview', 'localhost'],
  ['development', '', 'localhost.example.org']
])('blocks %s / %s / %s before generation', async (mode, vercel, host) => {
  jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: mode, VERCEL: '', VERCEL_ENV: vercel } as NodeJS.ProcessEnv);
  expect((await GET(new Request('http://' + host + '/api/test'))).status).toBe(404);
  expect(generateGeminiContent).not.toHaveBeenCalled();
  expect(generateGeminiStructuredContent).not.toHaveBeenCalled();
});

it('allows local development with mocked generation', async () => {
  jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'development', VERCEL: '', VERCEL_ENV: '' });
  expect((await GET(new Request('http://localhost:3000/api/test'))).status).toBe(200);
  expect(generateGeminiContent).toHaveBeenCalledTimes(1);
});
