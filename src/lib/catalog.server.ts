import { prisma } from '../../prisma/prisma';
import { usdPriceFilter } from './catalog';

export async function getBuildCatalogComponents(
  componentIds: readonly string[],
) {
  const ids = [...new Set(componentIds)];

  if (ids.length === 0) {
    return [];
  }

  const components = await prisma.component.findMany({
    where: {
      id: {
        in: ids,
      },
      ...usdPriceFilter,
    },

    select: {
      id: true,
      name: true,
      type: true,
      socket: true,
      price: true,
      currency: true,
      brand: true,
      specifications: true,
    },
  });

  return components.map((component) => {
    if (component.currency !== 'USD') {
      throw new Error('Unexpected catalog currency');
    }

    return {
      ...component,
      currency: 'USD' as const,
    };
  });
}