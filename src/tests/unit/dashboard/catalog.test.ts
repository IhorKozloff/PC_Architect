import { getComponentsByCategory, saveBuild, saveBuildAction } from '@/app/dashboard/actions';
import { auth } from '@/auth';
import { formatUsd } from '@/lib/utils';
import { validateBuildFromCatalog } from '@/lib/build-validation.server';
import { prisma } from '../../../../prisma/prisma';

jest.mock('@/auth', () => ({ auth: jest.fn(async () => ({ user: { id: 'owner' } })) }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('../../../../prisma/prisma', () => ({
  prisma: { component: { findMany: jest.fn() }, $transaction: jest.fn() }
}));

const drive = {
  id: 'disk', type: 'ssd', name: 'Disk', brand: 'Demo', price: 160, currency: 'USD', socket: null,
  specifications: {
    driveType: 'HDD', capacityGB: 2000, interface: 'SATA', formFactor: '3.5-inch',
    pcieGeneration: null, pcieLanes: null, alternatePcieLink: null
  }
};

const findMany = prisma.component.findMany as jest.Mock;
const transaction = prisma.$transaction as jest.Mock;

beforeEach(() => jest.clearAllMocks());

test('requires a valid session before reading or writing dashboard data', async () => {
  (auth as jest.Mock).mockResolvedValueOnce(null).mockResolvedValueOnce({ user: {} }).mockResolvedValueOnce(null);
  expect(await getComponentsByCategory('storage')).toEqual([]);
  expect((await saveBuild('PC', ['disk'])).success).toBe(false);
  const form = new FormData();
  form.set('name', 'PC');
  form.set('componentIds', 'disk');
  expect((await saveBuildAction({ status: 'idle' }, form)).status).toBe('error');
  expect(findMany).not.toHaveBeenCalled();
  expect(transaction).not.toHaveBeenCalled();
});

test('bounds both the direct action and serialized form before catalog lookup', async () => {
  expect((await saveBuild('a'.repeat(101), ['disk'])).success).toBe(false);
  expect((await saveBuild('PC', ['a'.repeat(65)])).success).toBe(false);
  expect((await saveBuild('PC', Array(9).fill('disk'))).success).toBe(false);
  const form = new FormData();
  form.set('name', 'PC');
  form.set('componentIds', ','.repeat(520) + 'disk');
  expect((await saveBuildAction({ status: 'idle' }, form)).status).toBe('error');
  expect(findMany).not.toHaveBeenCalled();
});

test('checks catalog JSON on the server and isolates malformed specifications', async () => {
  findMany.mockResolvedValueOnce([
    drive,
    { ...drive, type: 'motherboard', id: 'board', socket: 'AM5', specifications: { sataPorts: 0 } },
    { ...drive, type: 'cpu', id: 'cpu', socket: 42, specifications: 'invalid' },
    { ...drive, type: 'cooler', id: 'cooler', specifications: { supportedSockets: ['AM5'] } }
  ]);
  const { checks, issues } = await validateBuildFromCatalog({ componentIds: ['disk', 'board', 'cpu', 'cooler'] });
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    select: expect.objectContaining({ specifications: true, socket: true })
  }));
  expect(issues).toContainEqual(expect.objectContaining({ ruleId: 'storage-compatibility', status: 'failed' }));
  for (const ruleId of ['cpu-motherboard-socket', 'cooler-compatibility']) {
    expect(checks).toContainEqual(expect.objectContaining({ ruleId, status: 'unknown' }));
  }
});

test('formats whole dollars without scaling', () => {
  expect(formatUsd(160)).toBe('$160');
  expect(formatUsd(1000)).toBe('$1,000');
});

test('loads storage with typed specifications and preserves unknown values', async () => {
  findMany.mockResolvedValueOnce([drive, { ...drive, id: 'other', specifications: { cores: 8 } }]);
  const rows = await getComponentsByCategory('storage');
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { type: 'ssd', currency: 'USD', price: { gt: 0 } }, orderBy: { price: 'asc' }
  }));
  expect(rows[0]).toEqual(drive);
  expect(rows[1].specifications).toBeNull();
});

test('rejects the entire selection if a component is missing from the USD catalog', async () => {
  findMany.mockResolvedValueOnce([drive]);
  const result = await saveBuild('PC', ['disk', 'legacy']);
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: { in: ['disk', 'legacy'] }, currency: 'USD', price: { gt: 0 } }
  }));
  expect(result.success).toBe(false);
  expect(transaction).not.toHaveBeenCalled();
});

test('saves the server total and USD currency for the authenticated owner', async () => {
  findMany.mockResolvedValueOnce([drive]);
  const create = jest.fn().mockResolvedValue({ id: 'build' });
  const createMany = jest.fn();
  transaction.mockImplementationOnce(callback => callback({ build: { create }, buildComponent: { createMany } }));
  expect(await saveBuild('PC', ['disk'])).toEqual({ success: true, buildId: 'build' });
  expect(create).toHaveBeenCalledWith({
    data: { name: 'PC', userId: 'owner', currency: 'USD', totalPrice: 160 }
  });
  expect(createMany).toHaveBeenCalledWith({ data: [{ buildId: 'build', componentId: 'disk' }] });
});
