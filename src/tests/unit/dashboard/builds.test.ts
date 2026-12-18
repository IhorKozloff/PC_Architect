import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { prisma } from '../../../../prisma/prisma';
import { saveBuildAction } from '@/app/dashboard/actions';
import { manageBuild } from '@/app/dashboard/builds/actions';
import { getEditableBuild, listBuilds } from '@/app/dashboard/builds/data';

jest.mock('@/auth', () => ({ auth: jest.fn(async () => ({ user: { id: 'owner' } })) }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('../../../../prisma/prisma', () => ({
  prisma: {
    build: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn(), delete: jest.fn() },
    component: { findMany: jest.fn() }, $transaction: jest.fn()
  }
}));

const db = prisma.build as unknown as Record<string, jest.Mock>;
const part = { id: 'disk', name: 'Drive', type: 'ssd', price: 120, currency: 'USD', socket: null };
const row = { userId: 'owner', isPublic: false, id: 'mine', name: 'PC', createdAt: new Date(), components: [{ component: part }] };
const where = { id: 'mine', userId: 'owner' };

beforeEach(() => {
  jest.clearAllMocks();
  (prisma.component.findMany as jest.Mock).mockResolvedValue([part]);
});

function edit(id: string) {
  const form = new FormData();
  form.set('buildId', id);
  form.set('name', 'Edited');
  form.set('componentIds', 'disk');
  form.set('totalPrice', '1');
  form.set('userId', 'other');
  return saveBuildAction({ status: 'idle' }, form);
}

test('lists only owned builds with catalog totals and maps storage for editing', async () => {
  db.findMany.mockResolvedValueOnce([row]);
  expect(await listBuilds()).toMatchObject([{ total: 120, parts: [{ category: 'storage' }] }]);
  expect(db.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'owner' } }));
  db.findUnique.mockResolvedValueOnce(row);
  expect(await getEditableBuild('mine')).toMatchObject({ selected: { storage: { id: 'disk' } } });
});

test('private foreign builds cannot be opened, copied, edited, renamed or deleted', async () => {
  const foreign = { id: 'foreign', userId: 'owner' };
  db.findUnique.mockResolvedValue(null);
  db.update.mockRejectedValue(new Error('private database details'));
  db.delete.mockRejectedValue(new Error('private database details'));
  expect(await getEditableBuild('foreign')).toBeNull();
  expect((await edit('foreign')).status).toBe('error');
  for (const op of ['duplicate', 'rename', 'delete'] as const) {
    const result = await manageBuild(op, 'foreign', 'New');
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).not.toContain('private database details');
  }
  expect(db.findUnique.mock.calls.map(([args]) => args.where)).toEqual([
    foreign, { id: 'foreign', OR: [{ userId: 'owner' }, { isPublic: true }] }
  ]);
  for (const method of [db.update, db.delete]) {
    expect(method).toHaveBeenCalled();
    for (const [args] of method.mock.calls) expect(args.where).toEqual(foreign);
  }
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

test('edit replaces parts on the same owner record using catalog pricing', async () => {
  db.update.mockResolvedValueOnce(row);
  expect((await edit('mine')).status).toBe('success');
  expect(db.update).toHaveBeenCalledWith({
    where, data: { name: 'Edited', currency: 'USD', totalPrice: 120,
      components: { deleteMany: {}, create: [{ componentId: 'disk' }] } }
  });
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

test('duplicates owned parts under a newly generated id', async () => {
  db.findUnique.mockResolvedValueOnce({ name: 'PC', components: [{ componentId: 'disk' }] });
  const create = jest.fn().mockResolvedValue({ id: 'copy' });
  const createMany = jest.fn();
  (prisma.$transaction as jest.Mock).mockImplementationOnce(fn => fn({ build: { create }, buildComponent: { createMany } }));
  expect(await manageBuild('duplicate', 'mine')).toEqual({ success: true, buildId: 'copy' });
  expect(create).toHaveBeenCalledWith({ data: { name: 'PC Copy', userId: 'owner', totalPrice: 120, currency: 'USD' } });
  expect(createMany).toHaveBeenCalledWith({ data: [{ buildId: 'copy', componentId: 'disk' }] });
});

test('requires session, valid id and nonempty name before writes', async () => {
  (auth as jest.Mock).mockResolvedValueOnce(null);
  expect((await manageBuild('delete', 'mine')).success).toBe(false);
  expect((await manageBuild('rename', 'mine', '  ')).success).toBe(false);
  expect((await edit('')).status).toBe('error');
  expect(db.update).not.toHaveBeenCalled();
  expect(db.delete).not.toHaveBeenCalled();
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

test('renames and deletes only the matching owned record', async () => {
  db.update.mockResolvedValueOnce(row);
  db.delete.mockResolvedValueOnce(row);
  expect(await manageBuild('rename', 'mine', '  Studio  ')).toEqual({ success: true });
  expect(db.update).toHaveBeenCalledWith({ where, data: { name: 'Studio' } });
  expect(await manageBuild('delete', 'mine')).toEqual({ success: true });
  expect(db.delete).toHaveBeenCalledWith({ where });
});

test.each([
  ['publish', true], ['unpublish', false]
] as const)('%s updates only the owned build and refreshes both lists', async (operation, isPublic) => {
  const updated = { ...row, isPublic };
  db.update.mockResolvedValueOnce(updated);
  expect(await manageBuild(operation, row.id)).toEqual({ success: true });
  expect(db.update).toHaveBeenCalledWith({ where, data: { isPublic } });
  expect(revalidatePath).toHaveBeenCalledWith('/dashboard/builds');
  expect(revalidatePath).toHaveBeenCalledWith('/dashboard/builds/explore');
  db.findMany.mockResolvedValueOnce([updated]);
  expect(await listBuilds()).toMatchObject([{ id: row.id, isPublic }]);
});

test('rejects visibility changes without a session or with an invalid id', async () => {
  (auth as jest.Mock).mockResolvedValueOnce(null);
  expect((await manageBuild('publish', row.id)).success).toBe(false);
  expect((await manageBuild('unpublish', 'bad/id')).success).toBe(false);
  expect(db.update).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

test('legacy prices are never shown as USD or silently dropped on edit', async () => {
  const legacy = { ...row, components: [{ component: { ...part, currency: null } }] };
  db.findMany.mockResolvedValueOnce([legacy]);
  db.findUnique.mockResolvedValueOnce(legacy);
  expect(await listBuilds()).toMatchObject([{ total: null, parts: [{ price: null }] }]);
  expect(await getEditableBuild('mine')).toBeNull();
});

test('rechecks ownership when the session changes, including public builds', async () => {
  const other = { ...row, id: 'theirs', userId: 'other', isPublic: true };
  db.findMany.mockResolvedValueOnce([row, other]).mockResolvedValueOnce([row, other]);
  expect((await listBuilds()).map(build => build.id)).toEqual(['mine']);
  (auth as jest.Mock).mockResolvedValueOnce({ user: { id: 'other' } });
  expect((await listBuilds()).map(build => build.id)).toEqual(['theirs']);
  expect(db.findMany.mock.calls[1][0].where).toEqual({ userId: 'other' });
});

test('guests can browse public builds but cannot copy them or access personal builds', async () => {
  (auth as jest.Mock).mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(null);
  db.findMany.mockResolvedValueOnce([row, { ...row, id: 'shared', isPublic: true }]);
  expect(await listBuilds('explore')).toMatchObject([{ id: 'shared', owned: false, canCopy: false }]);
  expect(db.findMany.mock.calls[0][0].where).toEqual({ isPublic: true });
  expect(await manageBuild('duplicate', 'shared')).toMatchObject({ success: false });
  expect(prisma.$transaction).not.toHaveBeenCalled();
  await expect(listBuilds()).rejects.toThrow('NEXT_REDIRECT');
  expect(db.findMany).toHaveBeenCalledTimes(1);
});

test('explore includes public builds from all owners and hides private builds and email addresses', async () => {
  const other = { ...row, userId: 'other', user: { name: 'Alex', email: 'private@example.com' } };
  db.findMany.mockResolvedValueOnce([
    { ...row, id: 'private' }, { ...row, isPublic: true }, other,
    { ...other, isPublic: true, id: 'shared' },
    { ...other, isPublic: true, id: 'hidden', user: { name: 'private@example.com' } }
  ]);
  const builds = await listBuilds('explore');
  expect(builds.map(build => build.isPublic)).toEqual([true, true, true]);
  expect(db.findMany.mock.calls[0][0].where).toEqual({ isPublic: true });
  expect(db.findMany.mock.calls[0][0].select.user).toEqual({ select: { name: true } });
  expect(builds).toMatchObject([
    { id: 'mine', author: null, owned: true, canCopy: true },
    { id: 'shared', author: 'Alex', owned: false }, { id: 'hidden', author: 'Anonymous', owned: false }
  ]);
  expect(JSON.stringify(builds)).not.toMatch(/userId|private@example|"user"/);
  expect(builds[0].checks).toContainEqual(expect.objectContaining({ ruleId: 'budget', status: 'unknown' }));
});

test('public access permits copying but grants no write or editor access to the original', async () => {
  db.findUnique.mockImplementation(async ({ where }) => {
    if (where.id === 'shared' && where.OR?.some((filter: { isPublic?: boolean }) => filter.isPublic)) {
      return { name: 'Shared', components: [{ componentId: 'disk' }] };
    }
    return null;
  });
  db.update.mockRejectedValue(new Error('not found'));
  db.delete.mockRejectedValue(new Error('not found'));
  const create = jest.fn().mockResolvedValue({ id: 'new' });
  (prisma.$transaction as jest.Mock).mockImplementationOnce(fn => fn({ build: { create }, buildComponent: { createMany: jest.fn() } }));
  expect(await manageBuild('duplicate', 'shared')).toEqual({ success: true, buildId: 'new' });
  expect(create).toHaveBeenCalledWith({ data: { name: 'Shared Copy', userId: 'owner', currency: 'USD', totalPrice: 120 } });
  expect(await getEditableBuild('shared')).toBeNull();
  expect((await edit('shared')).status).toBe('error');
  expect((await manageBuild('rename', 'shared', 'Hijack')).success).toBe(false);
  expect((await manageBuild('publish', 'shared')).success).toBe(false);
  expect((await manageBuild('unpublish', 'shared')).success).toBe(false);
  expect((await manageBuild('delete', 'shared')).success).toBe(false);
  for (const [args] of [...db.update.mock.calls, ...db.delete.mock.calls]) {
    expect(args.where).toEqual({ id: 'shared', userId: 'owner' });
  }
});
