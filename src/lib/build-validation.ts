import { dbTypeToCategoryId, type Component, type ComponentCategoryId, type ComponentType } from './types';

const unsupportedChecks = [
  { ruleId: 'ram-compatibility', message: 'Memory type and motherboard memory support are unavailable.' },
  { ruleId: 'bios-compatibility', message: 'Motherboard firmware and CPU support data are unavailable.' },
  { ruleId: 'gpu-compatibility', message: 'Graphics card dimensions and interface specifications are unavailable.' },
  { ruleId: 'psu-compatibility', message: 'Power requirements and connector specifications are unavailable.' },
  { ruleId: 'case-compatibility', message: 'Case clearances and supported form factors are unavailable.' },
  { ruleId: 'cooler-compatibility', message: 'Cooler mounting and clearance specifications are unavailable.' }
] as const;

export type BuildValidationRule =
  | 'component-existence'
  | 'unique-component-ids'
  | 'valid-categories'
  | 'unique-categories'
  | 'completeness'
  | 'cpu-motherboard-socket'
  | 'budget'
  | (typeof unsupportedChecks)[number]['ruleId'];

export type BuildCheckStatus = 'passed' | 'warning' | 'failed' | 'unknown';

export type BuildCheck = {
  ruleId: BuildValidationRule;
  status: BuildCheckStatus;
  message: string;
  componentIds?: readonly string[];
};

export type BuildValidationRequest = {
  componentIds: readonly string[];
  budget?: number;
};

// Catalog types are checked at runtime so other data sources can use the same rules.
export type BuildCatalogComponent = Pick<Component, 'id' | 'price' | 'socket'> & { type: string };

export type BuildValidationInput = BuildValidationRequest & {
  components: readonly BuildCatalogComponent[];
};

export type BuildValidationResult = {
  checks: BuildCheck[];
  totalPrice: number;
  missingCategories: ComponentCategoryId[];
  issues: BuildCheck[];
};

function isComponentType(type: string): type is ComponentType {
  return Object.hasOwn(dbTypeToCategoryId, type);
}

function checkSockets(cpus: readonly BuildCatalogComponent[], motherboards: readonly BuildCatalogComponent[]): BuildCheck {
  const ruleId = 'cpu-motherboard-socket';
  const componentIds = [...cpus, ...motherboards].map(({ id }) => id);

  if (cpus.length !== 1 || motherboards.length !== 1) {
    return { ruleId, status: 'unknown', message: 'Select one CPU and one motherboard to compare sockets.', componentIds };
  }

  const cpuSocket = cpus[0].socket?.trim().toUpperCase();
  const motherboardSocket = motherboards[0].socket?.trim().toUpperCase();

  if (!cpuSocket || !motherboardSocket) {
    return { ruleId, status: 'unknown', message: 'Socket data is missing for the CPU or motherboard.', componentIds };
  }

  return cpuSocket === motherboardSocket
    ? { ruleId, status: 'passed', message: 'CPU and motherboard sockets match.', componentIds }
    : { ruleId, status: 'failed', message: `CPU socket ${cpuSocket} differs from motherboard socket ${motherboardSocket}.`, componentIds };
}

function checkBudget(budget: number | undefined, totalPrice: number, hasMissingComponents: boolean): BuildCheck {
  const ruleId = 'budget';

  if (budget === undefined) {
    return { ruleId, status: 'unknown', message: 'No budget was provided.' };
  }

  if (!Number.isFinite(budget) || budget < 0) {
    return { ruleId, status: 'failed', message: 'Budget must be a finite, non-negative amount.' };
  }

  if (hasMissingComponents) {
    return { ruleId, status: 'unknown', message: 'Prices are unavailable for some of the requested components.' };
  }

  return totalPrice <= budget
    ? { ruleId, status: 'passed', message: 'Selected components are within budget.' }
    : { ruleId, status: 'failed', message: 'Selected components exceed the budget.' };
}

export function validateBuild({ componentIds, budget, components }: BuildValidationInput): BuildValidationResult {
  const catalogById = new Map(components.map((component) => [component.id, component]));
  const requestedIds = new Set<string>();
  const duplicateIds = new Set<string>();
  const missingIds: string[] = [];
  const invalidCategoryIds: string[] = [];
  const byType = new Map<ComponentType, BuildCatalogComponent[]>();
  let totalPrice = 0;

  for (const id of componentIds) {
    if (requestedIds.has(id)) {
      duplicateIds.add(id);
      continue;
    }
    requestedIds.add(id);

    const component = catalogById.get(id);
    if (!component) {
      missingIds.push(id);
      continue;
    }

    totalPrice += component.price;
    if (!isComponentType(component.type)) {
      invalidCategoryIds.push(id);
      continue;
    }

    const group = byType.get(component.type) ?? [];
    group.push(component);
    byType.set(component.type, group);
  }

  const repeatedCategoryIds = [...byType.values()]
    .filter((group) => group.length > 1)
    .flatMap((group) => group.map(({ id }) => id));
  const missingCategories = Object.keys(dbTypeToCategoryId)
    .filter(isComponentType)
    .filter((type) => !byType.has(type))
    .map((type) => dbTypeToCategoryId[type]);

  const checks: BuildCheck[] = [
    missingIds.length > 0
      ? { ruleId: 'component-existence', status: 'failed', message: 'Some components were not found in the catalog.', componentIds: missingIds }
      : { ruleId: 'component-existence', status: 'passed', message: 'All requested components exist in the catalog.' },
    duplicateIds.size > 0
      ? { ruleId: 'unique-component-ids', status: 'failed', message: 'Some component IDs are repeated.', componentIds: [...duplicateIds] }
      : { ruleId: 'unique-component-ids', status: 'passed', message: 'Component IDs are unique.' },
    invalidCategoryIds.length > 0
      ? { ruleId: 'valid-categories', status: 'failed', message: 'Some components have an unsupported category.', componentIds: invalidCategoryIds }
      : { ruleId: 'valid-categories', status: 'passed', message: 'All found components have supported categories.' },
    repeatedCategoryIds.length > 0
      ? { ruleId: 'unique-categories', status: 'failed', message: 'Some categories contain more than one component.', componentIds: repeatedCategoryIds }
      : { ruleId: 'unique-categories', status: 'passed', message: 'Each category contains at most one component.' },
    missingCategories.length > 0
      ? { ruleId: 'completeness', status: 'warning', message: `Unfilled categories: ${missingCategories.join(', ')}.` }
      : { ruleId: 'completeness', status: 'passed', message: 'All build categories are filled.' },
    checkSockets(byType.get('cpu') ?? [], byType.get('motherboard') ?? []),
    checkBudget(budget, totalPrice, missingIds.length > 0),
    ...unsupportedChecks.map((check): BuildCheck => ({ ...check, status: 'unknown' }))
  ];

  return {
    checks,
    totalPrice,
    missingCategories,
    issues: checks.filter(({ status }) => status === 'failed' || status === 'warning')
  };
}
