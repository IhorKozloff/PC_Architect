import {
  validateBuild,
  type BuildValidationRequest,
} from '@/lib/build-validation';

import type {
  BuildAnalysisContext,
  ContextCatalogComponent,
} from './types';

export function createBuildAnalysisContext(
  request: BuildValidationRequest,
  catalog: readonly ContextCatalogComponent[],
): BuildAnalysisContext {
  const requestedIds = new Set(request.componentIds);

  const components = catalog
    .filter((component) =>
      requestedIds.has(component.id),
    )
    .map((component) => ({
      id: component.id,
      name: component.name,
      brand: component.brand,
      type: component.type,
      socket: component.socket,
      price: component.price,
      currency: component.currency,
      specifications: component.specifications ?? null,
    }));

  const foundIds = new Set(
    components.map((component) => component.id),
  );

  const missingComponentIds = [...requestedIds].filter(
    (id) => !foundIds.has(id),
  );

  const validation = validateBuild({
    ...request,
    components,
  });

  return {
    currency: 'USD',
    budget: request.budget ?? null,
    totalPrice: validation.totalPrice,
    isPriceComplete: missingComponentIds.length === 0,
    components,
    missingComponentIds,
    validation,
  };
}