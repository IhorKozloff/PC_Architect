import { prisma } from '../../prisma/prisma';
import { usdPriceFilter } from './catalog';
import { validateBuild, type BuildValidationRequest, type BuildValidationResult } from './build-validation';

export async function validateBuildFromCatalog(request: BuildValidationRequest): Promise<BuildValidationResult> {
  const ids = [...new Set(request.componentIds)];
  const components = ids.length === 0 ? [] : await prisma.component.findMany({
    where: { id: { in: ids }, ...usdPriceFilter },
    select: {
      id: true, type: true, socket: true, price: true,
      currency: true, brand: true, specifications: true
    }
  });

  return validateBuild({ ...request, components });
}
