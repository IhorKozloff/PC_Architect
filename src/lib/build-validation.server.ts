import { getBuildCatalogComponents } from './catalog.server';

import {
  validateBuild,
  type BuildValidationRequest,
  type BuildValidationResult,
} from './build-validation';

export async function validateBuildFromCatalog(
  request: BuildValidationRequest,
): Promise<BuildValidationResult> {
  const components = await getBuildCatalogComponents(
    request.componentIds,
  );

  return validateBuild({
    ...request,
    components,
  });
}