// PC Architect: expanded demo catalog (December 2026).
// Prices are whole USD, estimated US-market prices, not live offers.
// Apply the schema additions described in CATALOG_INTEGRATION.md before running.
// This seed does not delete users, builds, likes or catalog records.
import 'dotenv/config';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, ComponentType, Prisma } from './generated/prisma/client';

type MemoryType = 'DDR4' | 'DDR5';
type FormFactor = 'ATX' | 'Micro-ATX' | 'Mini-ITX' | 'E-ATX';
type PsuFormFactor = 'ATX' | 'SFX' | 'SFX-L';
type Socket = 'AM4' | 'AM5' | 'LGA1700' | 'LGA1851';
type GpuMemory = 'GDDR6' | 'GDDR6X' | 'GDDR7';
type Efficiency = '80 PLUS' | '80 PLUS Bronze' | '80 PLUS Gold' | '80 PLUS Platinum';
type PowerConnector = { kind: 'PCIe 8-pin' | '16-pin'; count: number };
type RadiatorMounts = { front: number[]; top: number[]; rear: number[]; side: number[]; bottom: number[] };

// Units are explicit. null means unknown / model-dependent, never zero.
type Specs = {
  cpu: {
    architecture: string; cores: number; threads: number;
    baseGHz: number; boostGHz: number; memoryTypes: MemoryType[];
    ratedPowerW: number; ratedPowerKind: 'TDP' | 'Processor Base Power';
    maxTurboPowerW: number | null; integratedGraphics: boolean;
  };
  gpu: {
    chip: string; vramGB: number; memoryType: GpuMemory;
    referenceBoardPowerW: number; recommendedSystemPsuW: number;
    pcieGeneration: number; pcieLanes: number;
    lengthMm: number | null; widthMm: number | null; thicknessMm: number | null;
    powerConnectors: PowerConnector[] | null;
    exactBoardModel: boolean;
  };
  motherboard: {
    chipset: string; formFactor: FormFactor; memoryType: MemoryType;
    memorySlots: number; m2Slots: number; sataPorts: number;
    primaryPcieGeneration: number; wifi: boolean;
    installedBiosVersion: null; cpuSupportList: null;
  };
  ram: {
    memoryType: MemoryType; totalCapacityGB: number; moduleCount: number;
    capacityPerModuleGB: number; speedMTs: number | null;
    casLatency: number | null; formFactor: 'DIMM'; ecc: boolean;
  };
  ssd: {
    driveType: 'SSD' | 'HDD'; capacityGB: number;
    interface: 'NVMe' | 'SATA'; formFactor: 'M.2 2280' | '2.5-inch' | '3.5-inch';
    pcieGeneration: number | null; pcieLanes: number | null;
    alternatePcieLink: { generation: number; lanes: number } | null;
  };
  psu: {
    ratedWattageW: number; efficiencyCertification: Efficiency;
    formFactor: PsuFormFactor; modularity: 'none' | 'semi' | 'full';
    atxStandard: string | null; lengthMm: number | null;
    pcie8PinConnectorCount: number | null; includedGpu16PinCableCount: number | null;
  };
  case: {
    supportedMotherboardFormFactors: FormFactor[];
    supportedPsuFormFactors: PsuFormFactor[];
    maxGpuLengthMm: number | null; maxAirCoolerHeightMm: number | null;
    maxPsuLengthMm: number | null; radiatorMountsMm: RadiatorMounts | null;
    clearanceNote: string;
  };
  cooler: {
    coolingType: 'air' | 'aio';
    supportedSockets: Socket[]; heightMm: number | null;
    radiatorSizeMm: number | null; radiatorThicknessMm: number | null;
    mountingNote: string;
  };
};

type CatalogType = keyof Specs;
type Entry<K extends CatalogType = CatalogType> = {
  type: K;
  name: string;
  brand: string;
  price: number; // whole US dollars
  currency: 'USD';
  socket: Socket | null;
  specifications: Specs[K];
  legacyName?: string; // maps the existing demo row to its clarified model
};

function entry<K extends CatalogType>(
  type: K, name: string, brand: string, price: number, socket: Socket | null,
  specifications: Specs[K], legacyName?: string
): Entry<K> {
  return { type, name, brand, price, currency: 'USD', socket, specifications, legacyName };
}

function cpu(
  name: string, brand: 'Intel' | 'AMD', price: number, socket: Socket,
  architecture: string, cores: number, threads: number, baseGHz: number, boostGHz: number,
  ratedPowerW: number, maxTurboPowerW: number | null, integratedGraphics: boolean,
  memoryTypes: MemoryType[]
) {
  return entry('cpu', name, brand, price, socket, {
    architecture, cores, threads, baseGHz, boostGHz, ratedPowerW, maxTurboPowerW,
    ratedPowerKind: brand === 'Intel' ? 'Processor Base Power' : 'TDP',
    integratedGraphics, memoryTypes
  });
}

type GpuBoard = Pick<Specs['gpu'], 'lengthMm' | 'widthMm' | 'thicknessMm' | 'powerConnectors'>;
function gpu(
  name: string, brand: string, price: number, chip: string,
  vramGB: number, memoryType: GpuMemory, referenceBoardPowerW: number,
  recommendedSystemPsuW: number, pcieGeneration: number, pcieLanes: number,
  board?: GpuBoard, legacyName?: string
) {
  return entry('gpu', name, brand, price, null, {
    chip, vramGB, memoryType, referenceBoardPowerW, recommendedSystemPsuW,
    pcieGeneration, pcieLanes, exactBoardModel: Boolean(board),
    lengthMm: board?.lengthMm ?? null, widthMm: board?.widthMm ?? null,
    thicknessMm: board?.thicknessMm ?? null, powerConnectors: board?.powerConnectors ?? null
  }, legacyName);
}

function motherboard(
  name: string, brand: string, price: number, socket: Socket,
  chipset: string, formFactor: FormFactor, memoryType: MemoryType, memorySlots: number,
  m2Slots: number, sataPorts: number, primaryPcieGeneration: number, wifi: boolean,
  legacyName?: string
) {
  return entry('motherboard', name, brand, price, socket, {
    chipset, formFactor, memoryType, memorySlots, m2Slots, sataPorts,
    primaryPcieGeneration, wifi, installedBiosVersion: null, cpuSupportList: null
  }, legacyName);
}

function ram(
  name: string, brand: string, price: number, memoryType: MemoryType,
  moduleCount: number, capacityPerModuleGB: number, speedMTs: number | null,
  casLatency: number | null, legacyName?: string
) {
  return entry('ram', name, brand, price, null, {
    memoryType, moduleCount, capacityPerModuleGB,
    totalCapacityGB: moduleCount * capacityPerModuleGB, speedMTs, casLatency,
    formFactor: 'DIMM', ecc: false
  }, legacyName);
}

function drive(
  name: string, brand: string, price: number, capacityGB: number,
  driveType: 'SSD' | 'HDD', formFactor: Specs['ssd']['formFactor'],
  pcieGeneration: number | null, pcieLanes: number | null = pcieGeneration === null ? null : 4,
  alternatePcieLink: Specs['ssd']['alternatePcieLink'] = null
) {
  // Keep the existing Prisma enum "ssd" for all storage, including HDD.
  return entry('ssd', name, brand, price, null, {
    driveType, capacityGB, formFactor, pcieGeneration, pcieLanes, alternatePcieLink,
    interface: pcieGeneration === null ? 'SATA' : 'NVMe'
  });
}

function psu(
  name: string, brand: string, price: number, ratedWattageW: number,
  efficiencyCertification: Efficiency, formFactor: PsuFormFactor,
  modularity: Specs['psu']['modularity'], atxStandard: string | null,
  lengthMm: number | null, pcie8PinConnectorCount: number | null,
  includedGpu16PinCableCount: number | null, legacyName?: string
) {
  return entry('psu', name, brand, price, null, {
    ratedWattageW, efficiencyCertification, formFactor, modularity, atxStandard,
    lengthMm, pcie8PinConnectorCount, includedGpu16PinCableCount
  }, legacyName);
}

const STANDARD_CLEARANCE = 'Published maximums are configuration-dependent; verify simultaneous radiator/fan, RAM, GPU and cable clearance.';
function pcCase(
  name: string, brand: string, price: number,
  supportedMotherboardFormFactors: FormFactor[], supportedPsuFormFactors: PsuFormFactor[],
  maxGpuLengthMm: number | null, maxAirCoolerHeightMm: number | null,
  maxPsuLengthMm: number | null, radiatorMountsMm: RadiatorMounts | null,
  clearanceNote = STANDARD_CLEARANCE, legacyName?: string
) {
  return entry('case', name, brand, price, null, {
    supportedMotherboardFormFactors, supportedPsuFormFactors, maxGpuLengthMm,
    maxAirCoolerHeightMm, maxPsuLengthMm, radiatorMountsMm, clearanceNote
  }, legacyName);
}

const COMMON_SOCKETS: Socket[] = ['AM4', 'AM5', 'LGA1700'];
const MOUNTING_NOTE = 'Check the exact revision, included mounting kit and CPU cooler clearance; socket match alone is not a cooling guarantee.';
function air(
  name: string, brand: string, price: number, heightMm: number,
  supportedSockets: Socket[], legacyName?: string
) {
  return entry('cooler', name, brand, price, null, {
    coolingType: 'air', supportedSockets, heightMm,
    radiatorSizeMm: null, radiatorThicknessMm: null, mountingNote: MOUNTING_NOTE
  }, legacyName);
}
function aio(
  name: string, brand: string, price: number, radiatorSizeMm: number,
  radiatorThicknessMm: number | null, supportedSockets: Socket[], legacyName?: string
) {
  return entry('cooler', name, brand, price, null, {
    coolingType: 'aio', supportedSockets, heightMm: null,
    radiatorSizeMm, radiatorThicknessMm, mountingNote: MOUNTING_NOTE
  }, legacyName);
}

// 18 CPU (was 10). Base GHz = P-core base for hybrid Intel CPUs.
// TDP/PBP and MTP have distinct meanings; do not treat them as measured draw.
const cpus: Entry<'cpu'>[] = [
  cpu('Intel Core i5-13600K', 'Intel', 210, 'LGA1700', 'Raptor Lake', 14, 20, 3.5, 5.1, 125, 181, true, ['DDR4', 'DDR5']),
  cpu('Intel Core i7-13700K', 'Intel', 285, 'LGA1700', 'Raptor Lake', 16, 24, 3.4, 5.4, 125, 253, true, ['DDR4', 'DDR5']),
  cpu('Intel Core i9-13900K', 'Intel', 350, 'LGA1700', 'Raptor Lake', 24, 32, 3.0, 5.8, 125, 253, true, ['DDR4', 'DDR5']),
  cpu('Intel Core i5-12400F', 'Intel', 110, 'LGA1700', 'Alder Lake', 6, 12, 2.5, 4.4, 65, 117, false, ['DDR4', 'DDR5']),
  cpu('Intel Core i3-12100F', 'Intel', 85, 'LGA1700', 'Alder Lake', 4, 8, 3.3, 4.3, 58, 89, false, ['DDR4', 'DDR5']),
  cpu('AMD Ryzen 5 7600X', 'AMD', 160, 'AM5', 'Zen 4', 6, 12, 4.7, 5.3, 105, null, true, ['DDR5']),
  cpu('AMD Ryzen 7 7800X3D', 'AMD', 360, 'AM5', 'Zen 4', 8, 16, 4.2, 5.0, 120, null, true, ['DDR5']),
  cpu('AMD Ryzen 9 7950X', 'AMD', 620, 'AM5', 'Zen 4', 16, 32, 4.5, 5.7, 170, null, true, ['DDR5']),
  cpu('AMD Ryzen 5 5600X', 'AMD', 195, 'AM4', 'Zen 3', 6, 12, 3.7, 4.6, 65, null, false, ['DDR4']),
  cpu('AMD Ryzen 7 5800X3D', 'AMD', 370, 'AM4', 'Zen 3', 8, 16, 3.4, 4.5, 105, null, false, ['DDR4']),
  // New
  cpu('Intel Core i5-14600K', 'Intel', 245, 'LGA1700', 'Raptor Lake Refresh', 14, 20, 3.5, 5.3, 125, 181, true, ['DDR4', 'DDR5']),
  cpu('Intel Core i7-14700K', 'Intel', 300, 'LGA1700', 'Raptor Lake Refresh', 20, 28, 3.4, 5.6, 125, 253, true, ['DDR4', 'DDR5']),
  cpu('Intel Core i5-14400F', 'Intel', 150, 'LGA1700', 'Raptor Lake Refresh', 10, 16, 2.5, 4.7, 65, 148, false, ['DDR4', 'DDR5']),
  cpu('Intel Core Ultra 5 245K', 'Intel', 245, 'LGA1851', 'Arrow Lake', 14, 14, 4.2, 5.2, 125, 159, true, ['DDR5']),
  cpu('AMD Ryzen 5 5600', 'AMD', 140, 'AM4', 'Zen 3', 6, 12, 3.5, 4.4, 65, null, false, ['DDR4']),
  cpu('AMD Ryzen 7 5700X', 'AMD', 190, 'AM4', 'Zen 3', 8, 16, 3.4, 4.6, 65, null, false, ['DDR4']),
  cpu('AMD Ryzen 5 9600X', 'AMD', 170, 'AM5', 'Zen 5', 6, 12, 3.9, 5.4, 65, null, true, ['DDR5']),
  cpu('AMD Ryzen 7 9800X3D', 'AMD', 410, 'AM5', 'Zen 5', 8, 16, 4.7, 5.2, 120, null, true, ['DDR5'])
];

// 16 GPU (was 9). Chip-only entries have null dimensions and connector layout.
// Reference board power may differ from custom partner cards.
const gpus: Entry<'gpu'>[] = [
  gpu('NVIDIA RTX 4070 Ti', 'NVIDIA', 680, 'GeForce RTX 4070 Ti', 12, 'GDDR6X', 285, 700, 4, 16),
  gpu('NVIDIA RTX 4080', 'NVIDIA', 1000, 'GeForce RTX 4080', 16, 'GDDR6X', 320, 750, 4, 16),
  gpu('NVIDIA RTX 4090', 'NVIDIA', 2500, 'GeForce RTX 4090', 24, 'GDDR6X', 450, 850, 4, 16),
  gpu('NVIDIA RTX 4060 Ti 8GB', 'NVIDIA', 350, 'GeForce RTX 4060 Ti', 8, 'GDDR6', 160, 550, 4, 8, undefined, 'NVIDIA RTX 4060 Ti'),
  gpu('NVIDIA RTX 3060 12GB', 'NVIDIA', 245, 'GeForce RTX 3060', 12, 'GDDR6', 170, 550, 4, 16, undefined, 'NVIDIA RTX 3060'),
  gpu('AMD RX 7900 XTX', 'AMD', 850, 'Radeon RX 7900 XTX', 24, 'GDDR6', 355, 800, 4, 16),
  gpu('AMD RX 7800 XT', 'AMD', 460, 'Radeon RX 7800 XT', 16, 'GDDR6', 263, 700, 4, 16),
  gpu('AMD RX 7700 XT', 'AMD', 380, 'Radeon RX 7700 XT', 12, 'GDDR6', 245, 700, 4, 16),
  gpu('AMD RX 6800', 'AMD', 330, 'Radeon RX 6800', 16, 'GDDR6', 250, 650, 4, 16),
  // New
  gpu('MSI GeForce RTX 4060 VENTUS 2X BLACK 8G OC', 'MSI', 300, 'GeForce RTX 4060', 8, 'GDDR6', 115, 550, 4, 8,
    { lengthMm: 199, widthMm: 120, thicknessMm: 41, powerConnectors: [{ kind: 'PCIe 8-pin', count: 1 }] }),
  gpu('MSI GeForce RTX 5060 8G VENTUS 2X OC', 'MSI', 370, 'GeForce RTX 5060', 8, 'GDDR7', 145, 550, 5, 8,
    { lengthMm: 197, widthMm: 120, thicknessMm: 41, powerConnectors: [{ kind: 'PCIe 8-pin', count: 1 }] }),
  gpu('ASUS TUF Gaming GeForce RTX 5070 12GB OC', 'ASUS', 730, 'GeForce RTX 5070', 12, 'GDDR7', 250, 750, 5, 16,
    { lengthMm: 329, widthMm: 140, thicknessMm: 62.5, powerConnectors: [{ kind: '16-pin', count: 1 }] }),
  gpu('NVIDIA RTX 5070 Ti', 'NVIDIA', 1100, 'GeForce RTX 5070 Ti', 16, 'GDDR7', 300, 750, 5, 16),
  gpu('NVIDIA RTX 5080 Founders Edition', 'NVIDIA', 1500, 'GeForce RTX 5080', 16, 'GDDR7', 360, 850, 5, 16,
    { lengthMm: 304, widthMm: 137, thicknessMm: null, powerConnectors: [{ kind: '16-pin', count: 1 }] }),
  gpu('AMD RX 9070 XT', 'AMD', 760, 'Radeon RX 9070 XT', 16, 'GDDR6', 304, 750, 5, 16),
  gpu('AMD RX 9060 XT 16GB', 'AMD', 465, 'Radeon RX 9060 XT', 16, 'GDDR6', 160, 450, 5, 16)
];

// 12 motherboards (was 7). DDR4/DDR5 variants are separate products.
// PCIe generation is the maximum advertised for the primary graphics slot.
const motherboards: Entry<'motherboard'>[] = [
  motherboard('ASUS PRIME Z790-P', 'ASUS', 190, 'LGA1700', 'Z790', 'ATX', 'DDR5', 4, 3, 4, 5, false),
  motherboard('MSI B760 GAMING PLUS WIFI', 'MSI', 140, 'LGA1700', 'B760', 'ATX', 'DDR5', 4, 2, 4, 4, true, 'MSI B760 GAMING PLUS'),
  motherboard('GIGABYTE B760 DS3H', 'GIGABYTE', 120, 'LGA1700', 'B760', 'ATX', 'DDR5', 4, 2, 4, 4, false),
  motherboard('ASUS TUF GAMING B650-PLUS', 'ASUS', 170, 'AM5', 'B650', 'ATX', 'DDR5', 4, 3, 4, 4, false),
  motherboard('MSI B650 GAMING PLUS WIFI', 'MSI', 130, 'AM5', 'B650', 'ATX', 'DDR5', 4, 2, 4, 4, true, 'MSI B650 GAMING PLUS'),
  motherboard('MSI B550 GAMING GEN3', 'MSI', 100, 'AM4', 'B550', 'ATX', 'DDR4', 4, 1, 6, 3, false),
  motherboard('ASUS PRIME B450-PLUS', 'ASUS', 90, 'AM4', 'B450', 'ATX', 'DDR4', 4, 1, 6, 3, false),
  // New
  motherboard('MSI MAG B650 TOMAHAWK WIFI', 'MSI', 180, 'AM5', 'B650', 'ATX', 'DDR5', 4, 3, 6, 4, true),
  motherboard('ASRock B650M Pro RS WiFi', 'ASRock', 150, 'AM5', 'B650', 'Micro-ATX', 'DDR5', 4, 3, 4, 4, true),
  motherboard('MSI PRO B760M-A WIFI DDR4', 'MSI', 125, 'LGA1700', 'B760', 'Micro-ATX', 'DDR4', 4, 2, 4, 4, true),
  motherboard('MSI PRO Z890-P WIFI', 'MSI', 200, 'LGA1851', 'Z890', 'ATX', 'DDR5', 4, 4, 4, 5, true),
  motherboard('ASUS TUF GAMING B550M-PLUS', 'ASUS', 115, 'AM4', 'B550', 'Micro-ATX', 'DDR4', 4, 2, 4, 4, false)
];

// 11 RAM kits (was 6); kit size, module count and rated transfer rate in MT/s.
const memory: Entry<'ram'>[] = [
  ram('Kingston FURY Beast 16GB (2x8GB) DDR4-3200 CL16', 'Kingston', 110, 'DDR4', 2, 8, 3200, 16, 'Kingston Fury 16GB DDR4'),
  ram('Kingston FURY Beast 32GB (2x16GB) DDR4-3200 CL16', 'Kingston', 210, 'DDR4', 2, 16, 3200, 16, 'Kingston Fury 32GB DDR4'),
  ram('Corsair Vengeance 16GB (2x8GB) DDR5-5200 CL40', 'Corsair', 280, 'DDR5', 2, 8, 5200, 40, 'Corsair Vengeance 16GB DDR5'),
  ram('Corsair Vengeance 32GB (2x16GB) DDR5-6000 CL36', 'Corsair', 480, 'DDR5', 2, 16, 6000, 36, 'Corsair Vengeance 32GB DDR5'),
  ram('Samsung 16GB DDR4-3200 UDIMM', 'Samsung', 100, 'DDR4', 1, 16, 3200, 22, 'Samsung 16GB DDR4'),
  ram('G.Skill Trident Z5 32GB (2x16GB) DDR5-6000 CL36', 'G.Skill', 490, 'DDR5', 2, 16, 6000, 36, 'G.Skill Trident Z5 32GB DDR5'),
  // New
  ram('Kingston FURY Beast 8GB DDR4-3200 CL16', 'Kingston', 60, 'DDR4', 1, 8, 3200, 16),
  ram('Corsair Vengeance LPX 64GB (2x32GB) DDR4-3200 CL16', 'Corsair', 420, 'DDR4', 2, 32, 3200, 16),
  ram('G.Skill Flare X5 32GB (2x16GB) DDR5-6000 CL30', 'G.Skill', 470, 'DDR5', 2, 16, 6000, 30),
  ram('Corsair Vengeance 48GB (2x24GB) DDR5-6000 CL36', 'Corsair', 630, 'DDR5', 2, 24, 6000, 36),
  ram('Kingston FURY Beast 64GB (2x32GB) DDR5-5600 CL40', 'Kingston', 1000, 'DDR5', 2, 32, 5600, 40)
];

// 14 storage drives (was 8). Decimal GB: 1 TB = 1000 GB.
const storage: Entry<'ssd'>[] = [
  drive('Samsung 980 500GB NVMe', 'Samsung', 100, 500, 'SSD', 'M.2 2280', 3),
  drive('Samsung 980 1TB NVMe', 'Samsung', 180, 1000, 'SSD', 'M.2 2280', 3),
  drive('Samsung 980 Pro 1TB NVMe', 'Samsung', 230, 1000, 'SSD', 'M.2 2280', 4),
  drive('WD Blue 1TB SATA SSD', 'Western Digital', 160, 1000, 'SSD', '2.5-inch', null),
  drive('Kingston NV2 1TB NVMe', 'Kingston', 145, 1000, 'SSD', 'M.2 2280', 4),
  drive('Kingston NV2 2TB NVMe', 'Kingston', 285, 2000, 'SSD', 'M.2 2280', 4),
  drive('Seagate BarraCuda 1TB HDD', 'Seagate', 55, 1000, 'HDD', '3.5-inch', null),
  drive('WD Blue 2TB HDD', 'Western Digital', 80, 2000, 'HDD', '3.5-inch', null),
  // New
  drive('Samsung 990 PRO 1TB NVMe', 'Samsung', 270, 1000, 'SSD', 'M.2 2280', 4),
  drive('Samsung 990 PRO 2TB NVMe', 'Samsung', 380, 2000, 'SSD', 'M.2 2280', 4),
  drive('WD_BLACK SN850X 2TB NVMe', 'Western Digital', 520, 2000, 'SSD', 'M.2 2280', 4),
  drive('Samsung 990 EVO Plus 1TB NVMe', 'Samsung', 260, 1000, 'SSD', 'M.2 2280', 4, 4, { generation: 5, lanes: 2 }),
  drive('Crucial MX500 1TB SATA SSD', 'Crucial', 175, 1000, 'SSD', '2.5-inch', null),
  drive('Silicon Power UD90 1TB NVMe', 'Silicon Power', 145, 1000, 'SSD', 'M.2 2280', 4)
];

// 12 PSUs (was 7). Connectors NOT guessed for unspecified revisions.
// A connector count is not the number of independent cables.
const powerSupplies: Entry<'psu'>[] = [
  psu('be quiet! System Power 10 550W', 'be quiet!', 60, 550, '80 PLUS Bronze', 'ATX', 'none', 'ATX 2.52', 140, null, 0, 'be quiet! 550W Bronze'),
  psu('be quiet! Pure Power 12 M 650W', 'be quiet!', 95, 650, '80 PLUS Gold', 'ATX', 'full', 'ATX 3.0', 160, 2, 1, 'be quiet! 650W Gold'),
  psu('be quiet! Pure Power 12 M 750W', 'be quiet!', 110, 750, '80 PLUS Gold', 'ATX', 'full', 'ATX 3.0', 160, 2, 1, 'be quiet! 750W Gold'),
  psu('Corsair CX650 650W', 'Corsair', 65, 650, '80 PLUS Bronze', 'ATX', 'none', null, null, null, 0, 'Corsair 650W Bronze'),
  psu('Corsair RM850x 850W (2021)', 'Corsair', 135, 850, '80 PLUS Gold', 'ATX', 'full', 'ATX 2.4', 180, null, 0, 'Corsair 850W Gold'),
  psu('DeepCool PF500 500W', 'DeepCool', 45, 500, '80 PLUS', 'ATX', 'none', 'ATX 2.4', 140, null, 0, 'DeepCool 500W'),
  psu('DeepCool PQ750M 750W', 'DeepCool', 95, 750, '80 PLUS Gold', 'ATX', 'full', null, 140, null, 0, 'DeepCool 750W Gold'),
  // New
  psu('Corsair RM750e 750W (2025)', 'Corsair', 105, 750, '80 PLUS Gold', 'ATX', 'full', 'ATX 3.1', 140, null, 1),
  psu('Corsair RM1000e 1000W (2025)', 'Corsair', 155, 1000, '80 PLUS Gold', 'ATX', 'full', 'ATX 3.1', 140, null, 1),
  psu('MSI MAG A850GL PCIE5 850W', 'MSI', 115, 850, '80 PLUS Gold', 'ATX', 'full', 'ATX 3.0', 140, 4, 1),
  psu('Seasonic FOCUS GX-750 (ATX 3.0)', 'Seasonic', 115, 750, '80 PLUS Gold', 'ATX', 'full', 'ATX 3.0', 140, null, 1),
  psu('Corsair SF750 750W (2024)', 'Corsair', 180, 750, '80 PLUS Platinum', 'SFX', 'full', 'ATX 3.1', 100, null, 1)
];

// 12 cases (was 7). Clearances are maximums under the manufacturer's conditions.
const MID_TOWER: FormFactor[] = ['ATX', 'Micro-ATX', 'Mini-ITX'];
const MICRO_TOWER: FormFactor[] = ['Micro-ATX', 'Mini-ITX'];
const cases: Entry<'case'>[] = [
  pcCase('DeepCool CC560', 'DeepCool', 60, MID_TOWER, ['ATX'], 370, 163, 170,
    { front: [120, 140, 240, 280, 360], top: [120, 240], rear: [120], side: [], bottom: [] }),
  pcCase('DeepCool CH370', 'DeepCool', 65, MICRO_TOWER, ['ATX'], 320, 165, 160,
    { front: [120, 140, 240, 280, 360], top: [120, 240], rear: [120], side: [], bottom: [] }),
  pcCase('Zalman S2', 'Zalman', 50, MID_TOWER, ['ATX'], 330, 156, 180, null),
  pcCase('Corsair 4000D Airflow', 'Corsair', 90, MID_TOWER, ['ATX'], 360, 170, 220,
    { front: [120, 140, 240, 280, 360], top: [120, 140, 240, 280], rear: [120], side: [], bottom: [] }),
  pcCase('NZXT H5 Flow (2022)', 'NZXT', 85, MID_TOWER, ['ATX'], 365, 165, null,
    { front: [120, 140, 240, 280], top: [120, 240], rear: [120], side: [], bottom: [] },
    'GPU limit excludes front fans/radiator; verify actual combined clearance.', 'NZXT H5 Flow'),
  pcCase('Lian Li Lancool 216', 'Lian Li', 100, MID_TOWER, ['ATX'], 392, 180, 220,
    { front: [240, 280, 360], top: [240, 280, 360], rear: [], side: [], bottom: [] }),
  pcCase('be quiet! Pure Base 500DX', 'be quiet!', 105, MID_TOWER, ['ATX'], 369, 190, 225,
    { front: [120, 140, 240, 280, 360], top: [120, 240], rear: [120, 140], side: [], bottom: [] }),
  // New
  pcCase('Fractal Design Pop Air', 'Fractal Design', 85, MID_TOWER, ['ATX'], 405, 170, 170,
    { front: [120, 140, 240, 280], top: [120, 240], rear: [120], side: [], bottom: [] }),
  pcCase('Fractal Design North (Mesh)', 'Fractal Design', 135, MID_TOWER, ['ATX'], 355, 170, null,
    { front: [120, 140, 240, 280, 360], top: [120, 240], rear: [120], side: [], bottom: [] },
    'GPU and cooler limits change with the side bracket/front radiator; verify selected configuration.'),
  pcCase('Montech AIR 903 MAX', 'Montech', 80, [...MID_TOWER, 'E-ATX'], ['ATX'], 400, 180, 240,
    { front: [120, 140, 240, 280, 360], top: [120, 140, 240, 280, 360], rear: [120, 140], side: [], bottom: [] },
    'E-ATX width and combined radiator clearances must be checked separately.'),
  pcCase('Cooler Master MasterBox NR200P (original)', 'Cooler Master', 100, ['Mini-ITX'], ['SFX', 'SFX-L'], 330, 155, 130,
    { front: [], top: [], rear: [92], side: [120, 140, 240, 280], bottom: [120, 240] },
    '155 mm cooler limit with vented panel; glass panel, GPU orientation and bottom radiator reduce clearance.'),
  pcCase('Corsair 3000D Airflow', 'Corsair', 75, MID_TOWER, ['ATX'], 360, 170, 220,
    { front: [120, 140, 240, 280, 360], top: [120, 140, 240, 280], rear: [120], side: [], bottom: [] })
];

// 16 coolers (was 9). No fabricated universal cooling-TDP ratings.
const coolers: Entry<'cooler'>[] = [
  air('DeepCool AK400', 'DeepCool', 30, 155, COMMON_SOCKETS),
  air('DeepCool AK620', 'DeepCool', 60, 160, COMMON_SOCKETS),
  air('be quiet! Pure Rock 2', 'be quiet!', 40, 155, COMMON_SOCKETS),
  air('Noctua NH-D15', 'Noctua', 110, 165, COMMON_SOCKETS),
  aio('DeepCool LS520 SE 240mm', 'DeepCool', 90, 240, 27, COMMON_SOCKETS, 'DeepCool LS520 SE 240мм'),
  aio('DeepCool LS720 360mm', 'DeepCool', 120, 360, 27, COMMON_SOCKETS, 'DeepCool LS720 360мм'),
  aio('Arctic Liquid Freezer II 240', 'ARCTIC', 85, 240, 38, COMMON_SOCKETS),
  aio('Arctic Liquid Freezer II 360', 'ARCTIC', 110, 360, 38, COMMON_SOCKETS),
  aio('MSI MAG CoreLiquid 240R', 'MSI', 75, 240, 27, ['AM4', 'LGA1700']),
  // New
  air('Thermalright Peerless Assassin 120 SE', 'Thermalright', 38, 155, COMMON_SOCKETS),
  air('Thermalright Phantom Spirit 120 SE', 'Thermalright', 45, 154, COMMON_SOCKETS),
  air('Noctua NH-U12S redux', 'Noctua', 55, 158, COMMON_SOCKETS),
  air('Noctua NH-D15 G2', 'Noctua', 150, 168, [...COMMON_SOCKETS, 'LGA1851']),
  aio('ARCTIC Liquid Freezer III 240', 'ARCTIC', 85, 240, 38, [...COMMON_SOCKETS, 'LGA1851']),
  aio('ARCTIC Liquid Freezer III 360', 'ARCTIC', 105, 360, 38, [...COMMON_SOCKETS, 'LGA1851']),
  air('be quiet! Dark Rock Pro 5', 'be quiet!', 100, 168, [...COMMON_SOCKETS, 'LGA1851'])
];

const catalog: Entry[] = [
  ...cpus, ...gpus, ...motherboards, ...memory, ...storage, ...powerSupplies, ...cases, ...coolers
];

const expectedCounts: Record<CatalogType, number> = {
  cpu: 18, gpu: 16, motherboard: 12, ram: 11, ssd: 14, psu: 12, case: 12, cooler: 16
};

function catalogKey(type: string, name: string) {
  return JSON.stringify([type, name]);
}

// Validate all rows before opening a write transaction.
function validateCatalog() {
  const keys = new Set<string>();
  const aliases = new Set<string>();
  const counts = new Map<string, number>();
  for (const component of catalog) {
    const key = catalogKey(component.type, component.name);
    if (keys.has(key)) throw new Error(`Duplicate catalog row: ${component.name}`);
    keys.add(key);
    counts.set(component.type, (counts.get(component.type) ?? 0) + 1);

    if (!Number.isSafeInteger(component.price) || component.price <= 0 || component.currency !== 'USD') {
      throw new Error(`Invalid USD price for ${component.name}`);
    }
    if (component.type === 'cpu' || component.type === 'motherboard') {
      if (!component.socket) throw new Error(`Missing socket: ${component.name}`);
    } else if (component.socket !== null) {
      throw new Error(`Unexpected socket: ${component.name}`);
    }
    if (component.legacyName) {
      const alias = catalogKey(component.type, component.legacyName);
      if (aliases.has(alias)) throw new Error(`Duplicate legacy alias: ${component.legacyName}`);
      aliases.add(alias);
    }
  }

  for (const alias of aliases) {
    if (keys.has(alias)) throw new Error(`Legacy alias conflicts with canonical name: ${alias}`);
  }
  for (const [type, expected] of Object.entries(expectedCounts)) {
    if (counts.get(type) !== expected) throw new Error(`Unexpected count for ${type}`);
  }
}

async function main(prisma: PrismaClient) {
  validateCatalog();
  console.log('Updating PC Architect catalog (USD)...');

  // Run as a single administrative seed job, not while users are editing builds.
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.component.findMany({
      select: { id: true, type: true, name: true, currency: true, price: true }
    });
    const byKey = new Map<string, (typeof existing)[number]>();
    for (const row of existing) {
      const key = catalogKey(row.type, row.name);
      if (byKey.has(key)) throw new Error(`Duplicate existing component: ${row.name}`);
      byKey.set(key, row);
    }

    let created = 0;
    let updated = 0;
    const matchedIds = new Set<string>();
    for (const component of catalog) {
      const current = byKey.get(catalogKey(component.type, component.name));
      const legacy = component.legacyName
        ? byKey.get(catalogKey(component.type, component.legacyName))
        : undefined;
      if (current && legacy && current.id !== legacy.id) {
        throw new Error(`Both old and new names exist: ${component.name}. Resolve duplicates manually.`);
      }
      const match = current ?? legacy;
      const data = {
        type: ComponentType[component.type],
        name: component.name,
        brand: component.brand,
        price: component.price,
        currency: component.currency,
        socket: component.socket,
        specifications: component.specifications satisfies Prisma.InputJsonObject
      };
      if (match) {
        await tx.component.update({ where: { id: match.id }, data });
        matchedIds.add(match.id);
        updated++;
      } else {
        await tx.component.create({ data });
        created++;
      }
    }

    // Never mix the old unidentified currency with dollars.
    // Extra catalog rows are retained only if explicitly priced in USD.
    const unconverted = existing.filter(row =>
      !matchedIds.has(row.id) &&
      (row.currency !== 'USD' || !Number.isSafeInteger(row.price) || row.price <= 0)
    );
    if (unconverted.length) {
      throw new Error(`Unconverted catalog items: ${unconverted.map(row => row.name).join(', ')}. Transaction rolled back.`);
    }

    // totalPrice is stored as Int; update it from the linked current USD prices.
    // User accounts, build IDs, component IDs and likes remain intact.
    const builds = await tx.build.findMany({
      select: {
        id: true,
        components: { select: { component: { select: { price: true, currency: true } } } }
      }
    });
    for (const build of builds) {
      if (build.components.some(item => item.component.currency !== 'USD')) {
        throw new Error(`Non-USD component in build ${build.id}`);
      }
      const totalPrice = build.components.reduce((sum, item) => sum + item.component.price, 0);
      if (!Number.isSafeInteger(totalPrice) || totalPrice > 2147483647 || totalPrice < 0) {
        throw new Error(`Invalid total for build ${build.id}`);
      }
      await tx.build.update({ where: { id: build.id }, data: { totalPrice, currency: 'USD' } });
    }
    return { created, updated, buildsRepriced: builds.length };
  }, { timeout: 60_000 });

  console.table(expectedCounts);
  console.log('Seed complete:', { catalogItems: catalog.length, ...result });
}

async function run() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });
  try {
    await main(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

// A dry-run validates data without accessing the database.
if (process.argv.includes('--dry-run')) {
  validateCatalog();
  console.table(expectedCounts);
  console.log(`Validated ${catalog.length} catalog entries; no database writes.`);
} else {
  run().catch(error => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  });
}
