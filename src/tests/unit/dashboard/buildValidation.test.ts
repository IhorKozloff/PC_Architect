import {
  validateBuild,
  type BuildCatalogComponent,
  type BuildValidationInput,
  type BuildValidationRule
} from '@/lib/build-validation';

const cpu = { id: 'cpu-1', type: 'cpu', socket: 'AM5', price: 120 };
const motherboard = { id: 'board-1', type: 'motherboard', socket: 'AM5', price: 80 };
const storage = { id: 'drive-1', type: 'ssd', socket: null, price: 30 };
const cooler = { id: 'cooler-1', type: 'cooler', socket: null, price: 20 };

function check(ruleId: BuildValidationRule, input: BuildValidationInput) {
  return validateBuild(input).checks.find((result) => result.ruleId === ruleId);
}

function selection(components: readonly BuildCatalogComponent[], budget?: number): BuildValidationInput {
  return { components, componentIds: components.map(({ id }) => id), budget };
}

describe('validateBuild', () => {
  it('passes when CPU and motherboard sockets match', () => {
    const input = selection([cpu, { ...motherboard, socket: ' am5 ' }]);

    expect(check('cpu-motherboard-socket', input)).toMatchObject({
      status: 'passed',
      componentIds: [cpu.id, motherboard.id]
    });
  });

  it('fails when CPU and motherboard sockets differ', () => {
    const input = selection([cpu, { ...motherboard, socket: 'LGA1700' }]);

    expect(check('cpu-motherboard-socket', input)).toMatchObject({
      status: 'failed',
      componentIds: [cpu.id, motherboard.id]
    });
  });

  it.each([null, ' '])('reports unknown when a socket is missing (%p)', (socket) => {
    const input = selection([cpu, { ...motherboard, socket }]);

    expect(check('cpu-motherboard-socket', input)).toMatchObject({ status: 'unknown' });
  });

  it.each([cpu, motherboard])('reports unknown when only $type is selected', (component) => {
    expect(check('cpu-motherboard-socket', selection([component]))).toMatchObject({
      status: 'unknown',
      componentIds: [component.id]
    });
  });

  it('warns for an incomplete build and uses UI category IDs', () => {
    const result = validateBuild(selection([cpu, storage, cooler]));

    expect(result.missingCategories).toEqual(expect.arrayContaining(['gpu', 'motherboard', 'ram', 'psu', 'case']));
    expect(result.missingCategories).toHaveLength(5);
    expect(result.issues).toEqual([expect.objectContaining({ ruleId: 'completeness', status: 'warning' })]);
  });

  it('passes completeness when all slots are filled', () => {
    const otherComponents = ['gpu', 'ram', 'psu', 'case'].map((type) => ({ id: type, type, socket: null, price: 10 }));
    const input = selection([cpu, motherboard, storage, cooler, ...otherComponents]);

    expect(validateBuild(input).missingCategories).toEqual([]);
    expect(check('completeness', input)).toMatchObject({ status: 'passed' });
  });

  it('rejects duplicate IDs without counting their price or category twice', () => {
    const input = { componentIds: [cpu.id, cpu.id], components: [cpu] };

    expect(check('unique-component-ids', input)).toMatchObject({ status: 'failed', componentIds: [cpu.id] });
    expect(check('unique-categories', input)).toMatchObject({ status: 'passed' });
    expect(validateBuild(input).totalPrice).toBe(cpu.price);
  });

  it('fails when different components occupy the same category', () => {
    const secondCpu = { ...cpu, id: 'cpu-2' };
    const input = selection([cpu, secondCpu, motherboard]);

    expect(check('unique-categories', input)).toMatchObject({ status: 'failed', componentIds: [cpu.id, secondCpu.id] });
    expect(check('cpu-motherboard-socket', input)).toMatchObject({ status: 'unknown' });
  });

  it('fails for a catalog entry with an unrecognized category', () => {
    const input = selection([{ ...storage, type: 'storage' }]);

    expect(check('valid-categories', input)).toMatchObject({ status: 'failed', componentIds: [storage.id] });
    expect(validateBuild(input).missingCategories).toContain('storage');
  });

  it('reports missing IDs and leaves the budget verdict unknown when prices are missing', () => {
    const input = { componentIds: [cpu.id, 'missing'], components: [cpu], budget: 500 };

    expect(check('component-existence', input)).toMatchObject({ status: 'failed', componentIds: ['missing'] });
    expect(check('budget', input)).toMatchObject({ status: 'unknown' });
    expect(validateBuild(input).totalPrice).toBe(cpu.price);
  });

  it('sums selected catalog prices and ignores unselected records', () => {
    const result = validateBuild({ componentIds: [cpu.id, motherboard.id], components: [cpu, motherboard, storage] });

    expect(result.totalPrice).toBe(200);
  });

  it.each([
    { budget: 199, status: 'failed' },
    { budget: 200, status: 'passed' },
    { budget: undefined, status: 'unknown' },
    { budget: Number.NaN, status: 'failed' }
  ])('returns $status for budget $budget', ({ budget, status }) => {
    expect(check('budget', selection([cpu, motherboard], budget))).toMatchObject({ status });
  });

  it('keeps compatibility unknown when only socket and price data are available', () => {
    const result = validateBuild(selection([cpu, motherboard]));
    const uncheckedRules = [
      'ram-compatibility',
      'bios-compatibility',
      'gpu-compatibility',
      'psu-compatibility',
      'case-compatibility',
      'cooler-compatibility'
    ];

    expect(result.checks).toEqual(expect.arrayContaining(
      uncheckedRules.map((ruleId) => expect.objectContaining({ ruleId, status: 'unknown' }))
    ));
  });
});
