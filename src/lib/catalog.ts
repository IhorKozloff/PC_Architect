import { z } from 'zod';
import type { Component, ComponentType } from './types';

const memory = z.enum(['DDR4', 'DDR5']);
const board = z.enum(['ATX', 'Micro-ATX', 'Mini-ITX', 'E-ATX']);
const psu = z.enum(['ATX', 'SFX', 'SFX-L']);
const optionalNumber = z.number().nullable();
const sizes = z.array(z.number());

export const specifications = {
  cpu: z.object({
    architecture: z.string(), cores: z.number(), threads: z.number(),
    baseGHz: z.number(), boostGHz: z.number(), memoryTypes: z.array(memory),
    ratedPowerW: z.number(), ratedPowerKind: z.enum(['TDP', 'Processor Base Power']),
    maxTurboPowerW: optionalNumber, integratedGraphics: z.boolean()
  }),
  gpu: z.object({
    chip: z.string(), vramGB: z.number(), memoryType: z.enum(['GDDR6', 'GDDR6X', 'GDDR7']),
    referenceBoardPowerW: z.number(), recommendedSystemPsuW: z.number(),
    pcieGeneration: z.number(), pcieLanes: z.number(),
    lengthMm: optionalNumber, widthMm: optionalNumber, thicknessMm: optionalNumber,
    powerConnectors: z.array(z.object({
      kind: z.enum(['PCIe 8-pin', '16-pin']), count: z.number()
    })).nullable(),
    exactBoardModel: z.boolean()
  }),
  motherboard: z.object({
    chipset: z.string(), formFactor: board, memoryType: memory,
    memorySlots: z.number(), m2Slots: z.number(), sataPorts: z.number(),
    primaryPcieGeneration: z.number(), wifi: z.boolean(),
    installedBiosVersion: z.null(), cpuSupportList: z.null()
  }),
  ram: z.object({
    memoryType: memory, totalCapacityGB: z.number(), moduleCount: z.number(),
    capacityPerModuleGB: z.number(), speedMTs: optionalNumber,
    casLatency: optionalNumber, formFactor: z.literal('DIMM'), ecc: z.boolean()
  }),
  ssd: z.object({
    driveType: z.enum(['SSD', 'HDD']), capacityGB: z.number(),
    interface: z.enum(['NVMe', 'SATA']), formFactor: z.enum(['M.2 2280', '2.5-inch', '3.5-inch']),
    pcieGeneration: optionalNumber, pcieLanes: optionalNumber,
    alternatePcieLink: z.object({ generation: z.number(), lanes: z.number() }).nullable()
  }),
  psu: z.object({
    ratedWattageW: z.number(),
    efficiencyCertification: z.enum(['80 PLUS', '80 PLUS Bronze', '80 PLUS Gold', '80 PLUS Platinum']),
    formFactor: psu, modularity: z.enum(['none', 'semi', 'full']),
    atxStandard: z.string().nullable(), lengthMm: optionalNumber,
    pcie8PinConnectorCount: optionalNumber, includedGpu16PinCableCount: optionalNumber
  }),
  case: z.object({
    supportedMotherboardFormFactors: z.array(board), supportedPsuFormFactors: z.array(psu),
    maxGpuLengthMm: optionalNumber, maxAirCoolerHeightMm: optionalNumber, maxPsuLengthMm: optionalNumber,
    radiatorMountsMm: z.object({ front: sizes, top: sizes, rear: sizes, side: sizes, bottom: sizes }).nullable(),
    clearanceNote: z.string()
  }),
  cooler: z.object({
    coolingType: z.enum(['air', 'aio']),
    supportedSockets: z.array(z.enum(['AM4', 'AM5', 'LGA1700', 'LGA1851'])),
    heightMm: optionalNumber, radiatorSizeMm: optionalNumber, radiatorThicknessMm: optionalNumber,
    mountingNote: z.string()
  })
} satisfies Record<ComponentType, z.ZodType>;

export const usdPriceFilter = { currency: 'USD', price: { gt: 0 } } as const;

export function toComponent(row: Omit<Component, 'specifications' | 'currency'> & {
  currency: string | null;
  specifications: unknown;
}): Component {
  if (row.currency !== 'USD' || row.price <= 0) throw new Error('Invalid USD price');
  const parsed = specifications[row.type].safeParse(row.specifications);
  // The schema is selected by the same discriminator as the returned component.
  return { ...row, currency: 'USD', specifications: parsed.data ?? null } as Component;
}
