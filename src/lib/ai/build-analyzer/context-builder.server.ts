import { getBuildCatalogComponents } from
  '@/lib/catalog.server';

import type { BuildValidationRequest } from
  '@/lib/build-validation';

import { createBuildAnalysisContext } from
  './context-builder';

import type { BuildAnalysisContext } from './types';

export async function createBuildAnalysisContextFromCatalog(
  request: BuildValidationRequest,
): Promise<BuildAnalysisContext> {
  const components = await getBuildCatalogComponents(
    request.componentIds,
  );

  return createBuildAnalysisContext(
    request,
    components,
  );
}