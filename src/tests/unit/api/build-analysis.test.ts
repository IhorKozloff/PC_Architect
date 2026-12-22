import { POST } from '@/app/api/ai/build-analysis/route';
import { auth } from '@/auth';
import { analyzeBuild } from '@/lib/ai/build-analyzer/analyzer';
import { prisma } from '../../../../prisma/prisma';

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('../../../../prisma/prisma', () => ({
  prisma: { build: { findFirst: jest.fn() } },
}));
jest.mock('@/lib/ai/build-analyzer/analyzer', () => ({
  analyzeBuild: jest.fn(),
  BuildAnalysisInputError: class extends Error {},
}));

function request(body: unknown = { buildId: 'saved' }) {
  return POST(new Request('http://localhost/api/ai/build-analysis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  jest.replaceProperty(process, 'env', {
    ...process.env, NODE_ENV: 'development', VERCEL_ENV: undefined,
  });
  (auth as jest.Mock).mockResolvedValue({ user: { id: 'viewer' } });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

it.each(['production', 'preview'])('disables analysis in %s', async env => {
  if (env === 'preview') process.env.VERCEL_ENV = env;
  else Object.assign(process.env, { NODE_ENV: env });
  expect((await request()).status).toBe(404);
  expect(auth).not.toHaveBeenCalled();
});

it('requires a session before reading a build', async () => {
  (auth as jest.Mock).mockResolvedValue(null);
  expect((await request()).status).toBe(401);
  expect(prisma.build.findFirst).not.toHaveBeenCalled();
});

it.each([{ buildId: '' }, { componentIds: ['cpu'] }, { buildId: 'saved', budget: 100 }])(
  'rejects invalid input %j', async body => {
    expect((await request(body)).status).toBe(400);
    expect(prisma.build.findFirst).not.toHaveBeenCalled();
  },
);

it('stops before analysis if no accessible build matches', async () => {
  (prisma.build.findFirst as jest.Mock).mockResolvedValue(null);
  expect((await request()).status).toBe(404);
  expect(analyzeBuild).not.toHaveBeenCalled();
});

it('limits access to owned or public builds and uses only stored IDs', async () => {
  (prisma.build.findFirst as jest.Mock).mockResolvedValue({
    components: [{ componentId: 'cpu' }, { componentId: 'gpu' }],
  });
  (analyzeBuild as jest.Mock).mockResolvedValue({ analysis: {} });
  expect((await request()).status).toBe(200);
  expect(prisma.build.findFirst).toHaveBeenCalledWith({
    where: { id: 'saved', OR: [{ userId: 'viewer' }, { isPublic: true }] },
    select: { components: { select: { componentId: true } } },
  });
  expect(analyzeBuild).toHaveBeenCalledWith({ componentIds: ['cpu', 'gpu'] });
});
