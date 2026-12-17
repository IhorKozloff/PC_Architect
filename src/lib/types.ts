import type { z } from 'zod';
import type { specifications } from './catalog';

export type ComponentCategory = {
  id: string;
  name: string;
  icon: string;
};

export type Component = {
  id: string;
  name: string;
  price: number;
  brand: string | null;
  currency: 'USD';
  socket: string | null;
} & {
  [K in ComponentType]: { type: K; specifications: z.infer<typeof specifications[K]> | null }
}[ComponentType];

export type ComponentType = 'cpu' | 'gpu' | 'ram' | 'ssd' | 'motherboard' | 'psu' | 'case' | 'cooler';

export const categoryIdToDbType: Record<string, ComponentType> = {
  cpu: 'cpu',
  gpu: 'gpu',
  ram: 'ram',
  storage: 'ssd',
  motherboard: 'motherboard',
  psu: 'psu',
  case: 'case',
  cooling: 'cooler'
};

export const dbTypeToCategoryId = {
  cpu: 'cpu',
  gpu: 'gpu',
  ram: 'ram',
  ssd: 'storage',
  motherboard: 'motherboard',
  psu: 'psu',
  case: 'case',
  cooler: 'cooling'
} as const satisfies Record<ComponentType, string>;

export type ComponentCategoryId = (typeof dbTypeToCategoryId)[ComponentType];
