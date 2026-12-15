import { prisma } from '../../prisma/prisma';
import { validateBuild, type BuildValidationRequest, type BuildValidationResult } from './build-validation';

export async function validateBuildFromCatalog(request: BuildValidationRequest): Promise<BuildValidationResult> {
  const ids = [...new Set(request.componentIds)];
  const components = ids.length === 0 ? [] : await prisma.component.findMany({
    where: { id: { in: ids } },
    select: { id: true, type: true, socket: true, price: true }
  });

  return validateBuild({ ...request, components });
}
