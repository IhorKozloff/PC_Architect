'use server';

import { categoryIdToDbType, Component } from '@/lib/types';
import { prisma } from '../../../prisma/prisma';
import { auth } from '@/auth';
import { revalidatePath } from 'next/cache';
import { appConfig } from '@/config/app.config';
import { validateBuildFromCatalog } from '@/lib/build-validation.server';
import { toComponent, usdPriceFilter } from '@/lib/catalog';
import { validBuildId } from './builds/data';

const maxComponents = Object.keys(categoryIdToDbType).length;
const maxIdLength = 64;
const maxNameLength = 100;

export type SaveBuildFromState = {
  status: 'idle' | 'success' | 'error',
  message?: string
};

export async function saveBuildAction(
  _prevState: SaveBuildFromState,
  formData: FormData
): Promise<SaveBuildFromState> {
  if (!(formData instanceof FormData)) {
    return { status: 'error', message: appConfig.ERRORS.SAVE_BUILD.INVALID_INPUT };
  }
  const id = formData.get('buildId');
  if (id !== null && !validBuildId(id)) {
    return { status: 'error', message: appConfig.ERRORS.SAVE_BUILD.INVALID_INPUT };
  }
  const name = formData.get('name') ?? '';
  const ids = formData.get('componentIds') ?? '';
  if (typeof name !== 'string' || typeof ids !== 'string' ||
      ids.length > maxComponents * (maxIdLength + 1) - 1) {
    return { status: 'error', message: appConfig.ERRORS.SAVE_BUILD.INVALID_INPUT };
  }
  const componentIds = ids
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

  const result = await saveBuild(name, componentIds, id ?? undefined);

  if (!result.success) {
    return {
      status: 'error',
      message: result.error
    };
  }

  return {
    status: 'success',
    message: 'Сборка успешно сохранена'
  };
}

export async function saveBuild(
  name: string,
  componentIds: string[],
  buildId?: string
): Promise<{ success: true; buildId: string } | { success: false; error: string }> {
  const session = await auth();

  if (!session?.user?.id) {
    return { success: false, error: appConfig.ERRORS.SAVE_BUILD.SIGN_IN_REQUIRED };
  }

  if ((buildId !== undefined && !validBuildId(buildId)) ||
      typeof name !== 'string' || name.length > maxNameLength ||
      !Array.isArray(componentIds) || componentIds.length > maxComponents ||
      componentIds.some(id => typeof id !== 'string' || !id.trim() || id.length > maxIdLength)) {
    return { success: false, error: appConfig.ERRORS.SAVE_BUILD.INVALID_INPUT };
  }

  const trimmedName = name.trim();

  if (!trimmedName) {
    return { success: false, error: appConfig.ERRORS.SAVE_BUILD.NAME_REQUIRED };
  }

  if (componentIds.length === 0) {
    return { success: false, error: appConfig.ERRORS.SAVE_BUILD.COMPONENTS_REQUIRED };
  }

  try {
    const { totalPrice, issues } = await validateBuildFromCatalog({ componentIds });

    if (issues.some(({ ruleId }) => ruleId === 'component-existence' || ruleId === 'unique-component-ids')) {
      return { success: false, error: appConfig.ERRORS.SAVE_BUILD.COMPONENTS_NOT_FOUND };
    }

    if (issues.some(check => check.ruleId === 'unique-categories')) {
      return { success: false, error: appConfig.ERRORS.SAVE_BUILD.INVALID_INPUT };
    }

    const build = buildId ? await prisma.build.update({
      where: { id: buildId, userId: session.user.id },
      data: {
        name: trimmedName, totalPrice, currency: 'USD',
        components: {
          deleteMany: {},
          create: componentIds.map(componentId => ({ componentId }))
        }
      }
    }) : await prisma.$transaction(
      async (tx) => {
        const newBuild = await tx.build.create({
          data: {
            name: trimmedName,
            totalPrice,
            currency: 'USD',
            userId: session.user.id
          }
        });

        await tx.buildComponent.createMany({
          data: componentIds.map(componentId => ({
            buildId: newBuild.id,
            componentId
          }))
        });

        return newBuild;
      }
    );

    revalidatePath('/dashboard');
    revalidatePath('/dashboard/builds');
    if (buildId) revalidatePath('/dashboard/builds/explore');

    return { success: true, buildId: build.id };
  } catch {
    return { success: false, error: appConfig.ERRORS.SAVE_BUILD.SAVE_FAILED };
  }
}

export async function getComponentsByCategory(categoryId: string): Promise<Component[]> {
  const session = await auth();
  if (!session?.user?.id || typeof categoryId !== 'string' || !Object.hasOwn(categoryIdToDbType, categoryId)) {
    return [];
  }

  const components = await prisma.component.findMany({
    where: { type: categoryIdToDbType[categoryId], ...usdPriceFilter },
    select: {
      id: true, type: true, name: true, socket: true, price: true,
      currency: true, brand: true, specifications: true
    },
    orderBy: { price: 'asc' }
  });

  return components.map(toComponent);
}
