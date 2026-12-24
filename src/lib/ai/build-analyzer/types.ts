import type {
  BuildCatalogComponent,
  BuildValidationResult,
} from '@/lib/build-validation';

export type ContextCatalogComponent =
  BuildCatalogComponent & {
    name: string;
    brand: string | null;
    currency: 'USD';
  };

export type BuildAnalysisContext = {
  currency: 'USD';
  budget: number | null;
  totalPrice: number;
  isPriceComplete: boolean;
  components: ContextCatalogComponent[];
  missingComponentIds: string[];
  validation: BuildValidationResult;
};