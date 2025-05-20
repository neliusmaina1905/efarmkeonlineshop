import { computePerGoatSplit, computeLotSplit } from '../lib/revenue';

describe('computePerGoatSplit', () => {
  test('returns full amount to farmer when no config', () => {
    const result = computePerGoatSplit(5000, null);
    expect(result.gross).toBe(5000);
    expect(result.county).toBe(0);
    expect(result.platform).toBe(0);
    expect(result.farmerNet).toBe(5000);
  });

  test('correctly splits with percent-based county and platform fees', () => {
    const config = {
      county: { type: 'percent', value: 5 },
      platform: { type: 'percent', value: 3 }
    };
    const result = computePerGoatSplit(10000, config);
    expect(result.gross).toBe(10000);
    expect(result.county).toBe(500);
    expect(result.platform).toBe(300);
    expect(result.farmerNet).toBe(9200);
  });

  test('correctly splits with flat-based county and platform fees', () => {
    const config = {
      county: { type: 'flat', value: 200 },
      platform: { type: 'flat', value: 100 }
    };
    const result = computePerGoatSplit(5000, config);
    expect(result.county).toBe(200);
    expect(result.platform).toBe(100);
    expect(result.farmerNet).toBe(4700);
  });

  test('farmerNet never goes below zero', () => {
    const config = {
      county: { type: 'flat', value: 3000 },
      platform: { type: 'flat', value: 3000 }
    };
    const result = computePerGoatSplit(5000, config);
    expect(result.farmerNet).toBe(0);
  });

  test('handles zero price correctly', () => {
    const result = computePerGoatSplit(0, null);
    expect(result.gross).toBe(0);
    expect(result.farmerNet).toBe(0);
  });

  test('handles mixed fee types', () => {
    const config = {
      county: { type: 'percent', value: 10 },
      platform: { type: 'flat', value: 500 }
    };
    const result = computePerGoatSplit(10000, config);
    expect(result.county).toBe(1000);
    expect(result.platform).toBe(500);
    expect(result.farmerNet).toBe(8500);
  });
});

describe('computeLotSplit', () => {
  test('computes totals correctly for a lot of goats', () => {
    const product = { price: 5000, quantity: 10 };
    const auction = {
      revenueConfig: {
        county: { type: 'percent', value: 5 },
        platform: { type: 'percent', value: 3 }
      }
    };
    const result = computeLotSplit(product, auction);
    expect(result.totals.gross).toBe(50000);
    expect(result.totals.county).toBe(2500);
    expect(result.totals.platform).toBe(1500);
    expect(result.totals.farmerNet).toBe(46000);
  });

  test('handles zero quantity', () => {
    const product = { price: 5000, quantity: 0 };
    const auction = { revenueConfig: null };
    const result = computeLotSplit(product, auction);
    expect(result.totals.gross).toBe(0);
    expect(result.totals.farmerNet).toBe(0);
  });

  test('handles missing product fields gracefully', () => {
    const result = computeLotSplit({}, {});
    expect(result.totals.gross).toBe(0);
  });
});