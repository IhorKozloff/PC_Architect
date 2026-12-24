import { createBuildAnalysisContext } from
  '@/lib/ai/build-analyzer/context-builder';

describe('AI Context Builder', () => {
  it('creates context for an incompatible build', () => {
    const result = createBuildAnalysisContext(
      {
        componentIds: ['cpu-1', 'motherboard-1'],
        budget: 250,
      },
      [
        {
          id: 'cpu-1',
          name: 'AMD Ryzen 5 5600',
          brand: 'AMD',
          type: 'cpu',
          socket: 'AM4',
          price: 100,
          currency: 'USD',
        },
        {
          id: 'motherboard-1',
          name: 'MSI B650 Tomahawk',
          brand: 'MSI',
          type: 'motherboard',
          socket: 'AM5',
          price: 130,
          currency: 'USD',
        },
      ],
    );

    console.log(JSON.stringify(result, null, 2));

    expect(result.totalPrice).toBe(230);

    expect(result.isPriceComplete).toBe(true);

    expect(result.components).toHaveLength(2);

    expect(result.validation.checks).toContainEqual(
      expect.objectContaining({
        ruleId: 'cpu-motherboard-socket',
        status: 'failed',
      }),
    );
  });
});