import getNearestHub, { minGoatsByHops, transportCostByHops } from '../lib/getNearestHub';

describe('getNearestHub', () => {
  test('returns correct data for Nairobi hub county', () => {
    const result = getNearestHub('Nairobi');
    expect(result.county).toBe('Nairobi');
    expect(result.hops).toBe(0);
    expect(result.cost).toBe(300);
    expect(result.minGoats).toBe(1);
  });

  test('returns correct data for Samburu hub county', () => {
    const result = getNearestHub('Samburu');
    expect(result.hops).toBe(0);
    expect(result.cost).toBe(300);
  });

  test('returns correct data for Machakos (1 hop from Nairobi)', () => {
    const result = getNearestHub('Machakos');
    expect(result.hops).toBe(1);
    expect(result.cost).toBe(7500);
    expect(result.minGoats).toBe(25);
  });

  test('returns correct data for Mandera (4 hops, high cost)', () => {
    const result = getNearestHub('Mandera');
    expect(result.hops).toBe(4);
    expect(result.cost).toBe(40000);
  });

  test('returns null county for unknown county', () => {
    const result = getNearestHub('UnknownCounty');
    expect(result.county).toBeNull();
    expect(result.hops).toBe(Infinity);
  });

  test('returns correct data for Kisumu (7 hops)', () => {
    const result = getNearestHub('Kisumu');
    expect(result.hops).toBe(7);
    expect(result.cost).toBe(40000);
  });

  test('returns correct data for Turkana (1 hop from Samburu)', () => {
    const result = getNearestHub('Turkana');
    expect(result.hops).toBe(1);
    expect(result.minGoats).toBe(25);
  });
});

describe('minGoatsByHops', () => {
  test('returns 1 for hub county (0 hops)', () => {
    expect(minGoatsByHops(0)).toBe(1);
  });

  test('returns 25 for non-hub county', () => {
    expect(minGoatsByHops(1)).toBe(25);
    expect(minGoatsByHops(5)).toBe(25);
  });
});

describe('transportCostByHops', () => {
  test('returns 300 for hub county', () => {
    expect(transportCostByHops(0)).toBe(300);
  });

  test('returns 7500 for 1-3 hops', () => {
    expect(transportCostByHops(1)).toBe(7500);
    expect(transportCostByHops(2)).toBe(7500);
    expect(transportCostByHops(3)).toBe(7500);
  });

  test('returns 40000 for 4+ hops', () => {
    expect(transportCostByHops(4)).toBe(40000);
    expect(transportCostByHops(10)).toBe(40000);
  });
});