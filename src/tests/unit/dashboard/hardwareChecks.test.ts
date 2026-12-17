import { validateBuild, type BuildCatalogComponent } from '@/lib/build-validation';
import type { HardwareRule } from '@/lib/hardware-checks';
import type { ComponentType } from '@/lib/types';

function part(type: ComponentType, specifications: unknown, socket: string | null = null): BuildCatalogComponent {
  return { type, id: type, socket, specifications, price: 100 };
}

function result(parts: BuildCatalogComponent[]) {
  return validateBuild({ components: parts, componentIds: parts.map(p => p.id) });
}

function check(rule: HardwareRule, ...parts: BuildCatalogComponent[]) {
  return result(parts).checks.find(c => c.ruleId === rule);
}

const cpu = part('cpu', { memoryTypes: ['DDR4', 'DDR5'] }, ' am5 ');
const board = part('motherboard', {
  memoryType: 'DDR5', memorySlots: 2, formFactor: 'ATX', sataPorts: 1, m2Slots: 1, primaryPcieGeneration: 3
}, 'AM5');
const ram = part('ram', { memoryType: 'DDR5', moduleCount: 2 });
const gpu = part('gpu', {
  exactBoardModel: true, lengthMm: 320, recommendedSystemPsuW: 750,
  powerConnectors: [{ kind: 'PCIe 8-pin', count: 2 }, { kind: '16-pin', count: 1 }]
});
const psu = part('psu', {
  formFactor: 'ATX', lengthMm: 160, ratedWattageW: 750,
  pcie8PinConnectorCount: 2, includedGpu16PinCableCount: 1
});
const mounts = { front: [], rear: [], bottom: [], side: [], top: [120, 240] };
const chassis = part('case', {
  supportedMotherboardFormFactors: ['Mini-ITX', 'ATX'], supportedPsuFormFactors: ['ATX'],
  maxGpuLengthMm: 320, maxPsuLengthMm: 160, maxAirCoolerHeightMm: 155, radiatorMountsMm: mounts
});
const air = part('cooler', { coolingType: 'air', heightMm: 155, supportedSockets: ['AM4', 'AM5'] });
const aio = part('cooler', { coolingType: 'aio', radiatorSizeMm: 240 });
const sata = part('ssd', { driveType: 'HDD', interface: 'SATA', formFactor: '3.5-inch' });
const nvme = part('ssd', { driveType: 'SSD', interface: 'NVMe', formFactor: 'M.2 2280', pcieGeneration: 5 });

type Scenario = {
  rule: HardwareRule;
  parts: BuildCatalogComponent[];
  mismatch: BuildCatalogComponent;
  invalid: BuildCatalogComponent;
};

const scenarios: Scenario[] = [
  {
    rule: 'ram-compatibility', parts: [cpu, board, ram],
    mismatch: part('cpu', { memoryTypes: ['DDR4'] }), invalid: part('cpu', { memoryTypes: [] })
  },
  {
    rule: 'ram-slots', parts: [ram, board],
    mismatch: part('ram', { moduleCount: 3 }), invalid: part('ram', { moduleCount: 1.5 })
  },
  {
    rule: 'case-compatibility', parts: [board, chassis],
    mismatch: part('motherboard', { formFactor: 'Micro-ATX' }), invalid: part('motherboard', { formFactor: 'unknown' })
  },
  {
    rule: 'gpu-compatibility', parts: [gpu, chassis],
    mismatch: part('gpu', { exactBoardModel: true, lengthMm: 321 }),
    invalid: part('gpu', { exactBoardModel: true, lengthMm: -1 })
  },
  {
    rule: 'psu-compatibility', parts: [psu, gpu],
    mismatch: part('psu', { ratedWattageW: 749 }), invalid: part('psu', { ratedWattageW: 0 })
  },
  {
    rule: 'gpu-power-connectors', parts: [psu, gpu],
    mismatch: part('psu', { pcie8PinConnectorCount: 2, includedGpu16PinCableCount: 0 }),
    invalid: part('psu', { pcie8PinConnectorCount: -1, includedGpu16PinCableCount: 1 })
  },
  {
    rule: 'psu-form-factor', parts: [psu, chassis],
    mismatch: part('psu', { formFactor: 'SFX' }), invalid: part('psu', { formFactor: 1 })
  },
  {
    rule: 'psu-length', parts: [psu, chassis],
    mismatch: part('psu', { lengthMm: 161 }), invalid: part('psu', { lengthMm: Infinity })
  },
  {
    rule: 'cooler-compatibility', parts: [air, cpu],
    mismatch: part('cooler', { supportedSockets: ['AM4'] }), invalid: part('cooler', { supportedSockets: ['?'] })
  },
  {
    rule: 'air-cooler-height', parts: [air, chassis],
    mismatch: part('cooler', { coolingType: 'air', heightMm: 156 }),
    invalid: part('cooler', { coolingType: 'air', heightMm: 0 })
  },
  {
    rule: 'radiator-mount', parts: [chassis, aio],
    mismatch: part('case', { radiatorMountsMm: { ...mounts, top: [360] } }),
    invalid: part('case', { radiatorMountsMm: { ...mounts, top: [-240] } })
  },
  {
    rule: 'storage-compatibility', parts: [board, sata],
    mismatch: part('motherboard', { sataPorts: 0 }), invalid: part('motherboard', { sataPorts: -1 })
  }
];

describe.each(scenarios)('$rule', ({ rule, parts, mismatch, invalid }) => {
  const [first, ...others] = parts;

  it('passes a supported combination including exact limits', () => {
    expect(check(rule, ...parts)).toMatchObject({
      status: 'passed', componentIds: expect.arrayContaining(parts.map(p => p.id))
    });
  });

  it('reports a mismatch in issues, treating GPU recommendations as advisory', () => {
    const status = rule === 'psu-compatibility' ? 'warning' : 'failed';
    expect(result([mismatch, ...others]).issues).toContainEqual(expect.objectContaining({ ruleId: rule, status }));
  });

  it('returns unknown for missing specifications', () => {
    expect(check(rule, { ...first, specifications: null }, ...others)?.status).toBe('unknown');
  });

  it('returns unknown if any participant is missing', () => {
    for (const item of parts) {
      expect(check(rule, ...parts.filter(p => p !== item))?.status).toBe('unknown');
    }
  });

  it('does not choose arbitrarily between duplicate categories', () => {
    expect(check(rule, ...parts, { ...first, id: 'duplicate' })?.status).toBe('unknown');
  });

  it('rejects invalid data without reporting incompatibility', () => {
    expect(check(rule, invalid, ...others)?.status).toBe('unknown');
  });
});

it('requires a common memory generation even on a dual-generation CPU', () => {
  expect(check('ram-compatibility', cpu, board, part('ram', { memoryType: 'DDR4' }))?.status).toBe('failed');
});

it('does not assume E-ATX width support', () => {
  expect(check('case-compatibility', part('motherboard', { formFactor: 'E-ATX' }),
    part('case', { supportedMotherboardFormFactors: ['E-ATX'] }))?.status).toBe('unknown');
});

it('requires an exact graphics card for dimensions and native connectors', () => {
  const family = part('gpu', {
    exactBoardModel: false, lengthMm: 321, powerConnectors: [{ kind: '16-pin', count: 1 }]
  });
  expect(check('gpu-compatibility', family, chassis)?.status).toBe('unknown');
  expect(check('gpu-power-connectors', family, psu)?.status).toBe('unknown');
});

it('sums repeated connector kinds and only needs counts for the requested kinds', () => {
  const item = { kind: 'PCIe 8-pin', count: 1 };
  const card = part('gpu', { exactBoardModel: true, powerConnectors: [item, item] });
  for (const [amount, status] of [[1, 'failed'], [2, 'passed'], [null, 'unknown']] as const) {
    expect(check('gpu-power-connectors', card, part('psu', { pcie8PinConnectorCount: amount }))?.status).toBe(status);
  }
});

it('leaves the other cooler technology and missing BIOS data unknown', () => {
  expect(check('air-cooler-height', aio, chassis)?.status).toBe('unknown');
  expect(check('radiator-mount', air, chassis)?.status).toBe('unknown');
  expect(check('bios-compatibility', cpu, board)?.status).toBe('unknown');
});

it('reports the nominal radiator position only', () => {
  expect(check('radiator-mount', aio, chassis)?.message).toContain('top');
});

it('distinguishes no M.2 slot from unknown slot capabilities regardless of PCIe generation', () => {
  expect(check('storage-compatibility', nvme, board)?.status).toBe('unknown');
  expect(check('storage-compatibility', nvme, part('motherboard', { m2Slots: 0 }))?.status).toBe('failed');
  expect(check('storage-compatibility', nvme, part('motherboard', { m2Slots: null }))?.status).toBe('unknown');
});

it('does not treat inconsistent drive data as a port mismatch', () => {
  const drive = part('ssd', { interface: 'NVMe', formFactor: '2.5-inch', driveType: 'SSD' });
  expect(check('storage-compatibility', drive, board)?.status).toBe('unknown');
});
