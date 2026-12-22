import { auth } from '@/auth';
import { isBuildAnalysisEnabled } from '@/lib/ai/build-analyzer/enabled.server';
import { redirect } from 'next/navigation';
import { validateBuild } from '@/lib/build-validation';
import { toComponent } from '@/lib/catalog';
import { dbTypeToCategoryId } from '@/lib/types';
import { prisma } from '../../../../prisma/prisma';

export function validBuildId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
}

async function viewerId() {
  const id = (await auth())?.user?.id;
  return validBuildId(id) ? id : null;
}

const selection = {
  id: true, name: true, createdAt: true,
  components: { select: { component: true } }
} as const;

export async function listBuilds(scope: 'mine' | 'explore' = 'mine') {
  const explore = scope === 'explore';
  const userId = await viewerId();
  const analysisAccess = isBuildAnalysisEnabled()
    ? (userId ? 'allowed' as const : 'guest' as const)
    : null;
  if (!userId && !explore) redirect('/login');
  const rows = await prisma.build.findMany({
    where: explore || !userId ? { isPublic: true } : { userId },
    select: {
      ...selection, userId: true, isPublic: true,
      user: explore && { select: { name: true } }
    },
    orderBy: { createdAt: 'desc' }
  });

  return rows.flatMap(({ id, name, createdAt, components, userId: authorId, isPublic, user }) => {
    const owned = userId !== null && authorId === userId;
    if (explore ? !isPublic : !owned) return [];
    const author = user?.name?.trim();
    const parts = components.map(row => row.component);
    const priced = parts.every(part => part.currency === 'USD' && part.price > 0);
    const result = validateBuild({ components: parts, componentIds: parts.map(part => part.id) });
    return {
      id, name, createdAt, owned, isPublic, canCopy: userId !== null,
      analysisAccess,
      author: owned ? null : author && !author.includes('@') ? author : 'Anonymous',
      parts: parts.map(({ id, name, type, price, currency }) => ({
        id, name, category: dbTypeToCategoryId[type],
        price: currency === 'USD' && price > 0 ? price : null
      })),
      total: priced ? result.totalPrice : null,
      checks: result.checks.map(({ ruleId, status, message }) => ({ ruleId, status, message }))
    };
  });
}

export type SavedBuild = Awaited<ReturnType<typeof listBuilds>>[number];

export async function getEditableBuild(id: unknown) {
  const userId = await viewerId();
  if (!userId) redirect('/login');
  if (!validBuildId(id)) return null;
  const row = await prisma.build.findUnique({ where: { id, userId }, select: selection }).catch(() => null);
  if (!row) return null;
  const parts = row.components.map(({ component }) => component);
  // Never silently drop an unpriced part or overwrite a repeated category on save.
  if (parts.some(part => part.currency !== 'USD' || part.price <= 0) ||
      new Set(parts.map(part => part.type)).size !== parts.length) return null;
  return {
    id: row.id, name: row.name,
    selected: Object.fromEntries(parts.map(part => [dbTypeToCategoryId[part.type], toComponent(part)]))
  };
}
