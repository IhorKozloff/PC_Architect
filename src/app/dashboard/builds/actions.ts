'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { prisma } from '../../../../prisma/prisma';
import { saveBuild } from '../actions';
import { validBuildId } from './data';

export type Operation = 'rename' | 'delete' | 'duplicate' | 'publish' | 'unpublish';

export async function manageBuild(operation: Operation, id: string, name?: string) {
  const failure = { success: false, error: 'Unable to change this build. Please try again.' };
  try {
    const userId = (await auth())?.user?.id;
    if (!userId || !validBuildId(id)) return failure;
    const where = { id, userId };
    switch (operation) {
    case 'publish':
    case 'unpublish':
      await prisma.build.update({ where, data: { isPublic: operation === 'publish' } });
      break;
    case 'rename':
      if (typeof name !== 'string' || !name.trim() || name.length > 100) {
        return { success: false, error: 'Enter a name between 1 and 100 characters.' };
      }
      await prisma.build.update({ where, data: { name: name.trim() } });
      break;
    case 'delete':
      await prisma.build.delete({ where });
      break;
    case 'duplicate': {
      const source = await prisma.build.findUnique({
        where: { id, OR: [{ userId }, { isPublic: true }] },
        select: { name: true, components: { select: { componentId: true } } }
      });
      if (!source) return failure;
      const copyName = source.name.slice(0, 95).trimEnd() + ' Copy';
      return await saveBuild(copyName, source.components.map(part => part.componentId));
    }
    default:
      return failure;
    }
    revalidatePath('/dashboard/builds');
    revalidatePath('/dashboard/builds/explore');
    revalidatePath('/dashboard');
    return { success: true } as const;
  } catch {
    return failure;
  }
}
