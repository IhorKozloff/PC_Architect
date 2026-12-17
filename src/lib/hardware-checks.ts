import { specifications } from './catalog';
import type { BuildCatalogComponent, BuildCheck } from './build-validation';
import type { ComponentType } from './types';

const dependencies = {
  'ram-compatibility': ['cpu', 'motherboard', 'ram'],
  'ram-slots': ['motherboard', 'ram'],
  'bios-compatibility': ['cpu', 'motherboard'],
  'case-compatibility': ['motherboard', 'case'],
  'gpu-compatibility': ['gpu', 'case'],
  'psu-compatibility': ['gpu', 'psu'],
  'gpu-power-connectors': ['gpu', 'psu'],
  'psu-form-factor': ['psu', 'case'],
  'psu-length': ['psu', 'case'],
  'cooler-compatibility': ['cpu', 'cooler'],
  'air-cooler-height': ['cooler', 'case'],
  'radiator-mount': ['cooler', 'case'],
  'storage-compatibility': ['ssd', 'motherboard']
} as const satisfies Record<string, readonly ComponentType[]>;

export type HardwareRule = keyof typeof dependencies;
type Verdict = Pick<BuildCheck, 'status' | 'message'>;
type Groups = ReadonlyMap<ComponentType, readonly BuildCatalogComponent[]>;

function unknown(message: string): Verdict {
  return { status: 'unknown', message };
}

function compare(matches: boolean, message: string): Verdict {
  return { status: matches ? 'passed' : 'failed', message };
}

function positive(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function count(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function clearance(label: string, size?: number | null, limit?: number | null): Verdict {
  if (!positive(size) || !positive(limit)) return unknown(label + ' or case limit is unavailable.');
  return compare(size <= limit,
    `${label}: ${size} mm, case maximum: ${limit} mm. Check simultaneous fan, radiator and cable clearance.`);
}

// Validate the fields supplied by the catalog without requiring unrelated specifications.
const cpuSchema = specifications.cpu.partial();
const boardSchema = specifications.motherboard.partial();
const ramSchema = specifications.ram.partial();
const gpuSchema = specifications.gpu.partial();
const psuSchema = specifications.psu.partial();
const caseSchema = specifications.case.partial();
const coolerSchema = specifications.cooler.partial();
const driveSchema = specifications.ssd.partial();

function connectors(gpu?: ReturnType<typeof gpuSchema.parse>, psu?: ReturnType<typeof psuSchema.parse>): Verdict {
  const required = gpu?.powerConnectors;
  if (!gpu?.exactBoardModel || !required?.length || required.some(item => !count(item.count) || !item.count)) {
    return unknown('Exact GPU connector requirements are unavailable.');
  }

  const needed = { 'PCIe 8-pin': 0, '16-pin': 0 };
  for (const item of required) needed[item.kind] += item.count;
  const available = {
    'PCIe 8-pin': psu?.pcie8PinConnectorCount,
    '16-pin': psu?.includedGpu16PinCableCount
  };
  const kinds = (['PCIe 8-pin', '16-pin'] as const).filter(kind => needed[kind] > 0);
  if (kinds.some(kind => !count(available[kind]) || !count(needed[kind]))) {
    return unknown('Required PSU connector counts are unavailable or invalid.');
  }
  const details = kinds.map(kind => `${kind}: ${needed[kind]} required, ${available[kind]} supplied`);
  return compare(kinds.every(kind => available[kind]! >= needed[kind]),
    details.join('; ') + '. Native connections only. Verify independent cables and power ratings.');
}

function storage(drive?: ReturnType<typeof driveSchema.parse>, board?: ReturnType<typeof boardSchema.parse>): Verdict {
  if (drive?.formFactor === 'M.2 2280') {
    if (drive.driveType !== 'SSD' || !drive.interface || !count(board?.m2Slots)) {
      return unknown('M.2 drive or slot information is incomplete.');
    }
    if (!board.m2Slots) return compare(false, 'No onboard M.2 slot for this drive.');
    return unknown(`${board.m2Slots} M.2 slot(s). Support for 2280 and ${drive.interface} per slot is unspecified.`);
  }
  if (drive?.interface !== 'SATA' || !drive.driveType ||
      (drive.formFactor !== '2.5-inch' && drive.formFactor !== '3.5-inch') ||
      drive.pcieGeneration != null || drive.pcieLanes != null || !count(board?.sataPorts)) {
    return unknown('Drive interface, physical format or motherboard port data is incomplete or inconsistent.');
  }
  return compare(board.sataPorts > 0, `SATA drive, ${board.sataPorts} motherboard SATA port(s). Verify bay and power separately.`);
}

export function checkHardware(groups: Groups): BuildCheck[] {
  function one(type: ComponentType) {
    const group = groups.get(type);
    return group?.length === 1 ? group[0] : undefined;
  }

  const cpu = cpuSchema.safeParse(one('cpu')?.specifications).data;
  const board = boardSchema.safeParse(one('motherboard')?.specifications).data;
  const ram = ramSchema.safeParse(one('ram')?.specifications).data;
  const gpu = gpuSchema.safeParse(one('gpu')?.specifications).data;
  const psu = psuSchema.safeParse(one('psu')?.specifications).data;
  const chassis = caseSchema.safeParse(one('case')?.specifications).data;
  const cooler = coolerSchema.safeParse(one('cooler')?.specifications).data;
  const drive = driveSchema.safeParse(one('ssd')?.specifications).data;

  function check(ruleId: HardwareRule, evaluate: () => Verdict): BuildCheck {
    const types = dependencies[ruleId];
    const componentIds = types.flatMap(type => (groups.get(type) ?? []).map(part => part.id));
    const verdict = types.every(one) ? evaluate() : unknown('Select exactly one of each: ' + types.join(', ') + '.');
    return { ruleId, componentIds, ...verdict };
  }

  return [
    check('ram-compatibility', () => {
      if (!cpu?.memoryTypes?.length || !board?.memoryType || !ram?.memoryType) {
        return unknown('CPU, board or RAM memory generation is unavailable.');
      }
      return compare(board.memoryType === ram.memoryType && cpu.memoryTypes.includes(ram.memoryType),
        `CPU: ${cpu.memoryTypes.join('/')}, motherboard: ${board.memoryType}, RAM: ${ram.memoryType}.`);
    }),
    check('ram-slots', () => {
      if (!count(board?.memorySlots) || !count(ram?.moduleCount) || !ram.moduleCount) {
        return unknown('Memory slot or module count is unavailable or invalid.');
      }
      return compare(ram.moduleCount <= board.memorySlots, `${ram.moduleCount} modules for ${board.memorySlots} slots.`);
    }),
    check('bios-compatibility', () => unknown('Installed BIOS and CPU support list are unavailable.')),
    check('case-compatibility', () => {
      const formats = chassis?.supportedMotherboardFormFactors;
      if (!board?.formFactor || !formats?.length) return unknown('Motherboard or case form factor data is unavailable.');
      if (board.formFactor === 'E-ATX' && formats.includes('E-ATX')) {
        return unknown('E-ATX is listed but board width and case width limit are unspecified.');
      }
      return compare(formats.includes(board.formFactor), `Motherboard: ${board.formFactor}. Case: ${formats.join(', ')}.`);
    }),
    check('gpu-compatibility', () => gpu?.exactBoardModel
      ? clearance('GPU length', gpu.lengthMm, chassis?.maxGpuLengthMm)
      : unknown('GPU length requires an exact board model.')),
    check('psu-compatibility', () => {
      const watts = psu?.ratedWattageW;
      const target = gpu?.recommendedSystemPsuW;
      if (!positive(watts) || !positive(target)) return unknown('PSU rating or GPU recommendation is unavailable.');
      return {
        status: watts >= target ? 'passed' : 'warning',
        message: `PSU: ${watts} W. GPU system recommendation: ${target} W. Actual system load is unknown.`
      };
    }),
    check('gpu-power-connectors', () => connectors(gpu, psu)),
    check('psu-form-factor', () => {
      const formats = chassis?.supportedPsuFormFactors;
      if (!psu?.formFactor || !formats?.length) return unknown('PSU or case form factor data is unavailable.');
      return compare(formats.includes(psu.formFactor), `PSU: ${psu.formFactor}. Case: ${formats.join(', ')}.`);
    }),
    check('psu-length', () => clearance('PSU length', psu?.lengthMm, chassis?.maxPsuLengthMm)),
    check('cooler-compatibility', () => {
      const socket = one('cpu')?.socket;
      const parsed = specifications.cooler.shape.supportedSockets.element.safeParse(
        typeof socket === 'string' ? socket.trim().toUpperCase() : null
      );
      if (!parsed.success || !cooler?.supportedSockets?.length) return unknown('CPU socket or mounting support is unknown.');
      return compare(cooler.supportedSockets.includes(parsed.data),
        `CPU: ${parsed.data}. Cooler mounts: ${cooler.supportedSockets.join(', ')}. Verify the included kit and revision.`);
    }),
    check('air-cooler-height', () => cooler?.coolingType === 'air'
      ? clearance('Air cooler height', cooler.heightMm, chassis?.maxAirCoolerHeightMm)
      : unknown('Requires an air cooler.')),
    check('radiator-mount', () => {
      const size = cooler?.radiatorSizeMm;
      const mounts = chassis?.radiatorMountsMm;
      if (cooler?.coolingType !== 'aio' || !positive(size) || !mounts) {
        return unknown('Requires an AIO with known radiator size and case mounts.');
      }
      const sizes = Object.values(mounts).flat();
      if (!sizes.every(positive)) return unknown('Invalid radiator mount dimensions.');
      const positions = Object.entries(mounts).filter(([, list]) => list.includes(size)).map(([side]) => side);
      return compare(positions.length > 0,
        `${size} mm radiator positions: ${positions.join(', ') || 'none'}. Verify thickness, fans and GPU clearance.`);
    }),
    check('storage-compatibility', () => storage(drive, board))
  ];
}
