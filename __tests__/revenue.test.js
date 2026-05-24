// cart stock validation suite included
import { computePerGoatSplit, computeLotSplit } from '../lib/revenue';
import { createMocks } from 'node-mocks-http'
import orderHandler from '../pages/api/orders/index'
import ProductModel from '../models/Product'
import OrderModel from '../models/Order'

jest.mock('../lib/mongodb', () => jest.fn().mockResolvedValue(true))
jest.mock('../models/Product', () => ({ __esModule: true, default: { findById: jest.fn() } }))
jest.mock('../models/Order', () => ({ __esModule: true, default: { create: jest.fn(), find: jest.fn() } }))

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

const baseOrderData = {
  customerName: 'Test Farmer',
  phone: '0712345678',
  county: 'Nairobi',
  constituency: 'Westlands',
  ward: 'Parklands',
  town: 'Nairobi',
  total: 10000,
  paid: 0,
  balance: 10000,
  paymentMethod: 'mpesa',
}

const mockProductStock = (quantity) => {
  ProductModel.findById.mockReturnValue({
    select: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue({ quantity, sold: false, approved: true }),
    }),
  })
}

describe('POST /api/orders - cart stock validation', () => {
  beforeEach(() => jest.clearAllMocks())

  test('rejects cart when duplicate product entries exceed available stock', async () => {
    mockProductStock(5)
    const { req, res } = createMocks({ method: 'POST', body: { ...baseOrderData, cart: [{ id: '507f1f77bcf86cd799439011', quantity: 4, name: 'Goat', price: 5000 }, { id: '507f1f77bcf86cd799439011', quantity: 4, name: 'Goat', price: 5000 }] } })
    await orderHandler(req, res)
    expect(res._getStatusCode()).toBe(409)
    expect(JSON.parse(res._getData()).error).toMatch(/out of stock/i)
  })

  test('accepts cart when duplicate product entries are within available stock', async () => {
    mockProductStock(10)
    OrderModel.create.mockResolvedValue({ _id: 'order123', ...baseOrderData })
    const { req, res } = createMocks({ method: 'POST', body: { ...baseOrderData, cart: [{ id: '507f1f77bcf86cd799439011', quantity: 3, name: 'Goat', price: 5000 }, { id: '507f1f77bcf86cd799439011', quantity: 3, name: 'Goat', price: 5000 }] } })
    await orderHandler(req, res)
    expect(res._getStatusCode()).toBe(201)
  })

  test('rejects cart when single product quantity exceeds available stock', async () => {
    mockProductStock(3)
    const { req, res } = createMocks({ method: 'POST', body: { ...baseOrderData, cart: [{ id: '507f1f77bcf86cd799439011', quantity: 5, name: 'Goat', price: 5000 }] } })
    await orderHandler(req, res)
    expect(res._getStatusCode()).toBe(409)
    expect(JSON.parse(res._getData()).error).toMatch(/out of stock/i)
  })

  test('accepts cart when single product quantity is within available stock', async () => {
    mockProductStock(10)
    OrderModel.create.mockResolvedValue({ _id: 'order123', ...baseOrderData })
    const { req, res } = createMocks({ method: 'POST', body: { ...baseOrderData, cart: [{ id: '507f1f77bcf86cd799439011', quantity: 5, name: 'Goat', price: 5000 }] } })
    await orderHandler(req, res)
    expect(res._getStatusCode()).toBe(201)
  })

  test('rejects cart with three duplicate entries that together exceed stock', async () => {
    mockProductStock(5)
    const { req, res } = createMocks({ method: 'POST', body: { ...baseOrderData, cart: [{ id: '507f1f77bcf86cd799439011', quantity: 2, name: 'Goat', price: 5000 }, { id: '507f1f77bcf86cd799439011', quantity: 2, name: 'Goat', price: 5000 }, { id: '507f1f77bcf86cd799439011', quantity: 2, name: 'Goat', price: 5000 }] } })
    await orderHandler(req, res)
    expect(res._getStatusCode()).toBe(409)
    expect(JSON.parse(res._getData()).error).toMatch(/out of stock/i)
  })

  test('rejects order when cart is empty', async () => {
    const { req, res } = createMocks({ method: 'POST', body: { ...baseOrderData, cart: [] } })
    await orderHandler(req, res)
    expect(res._getStatusCode()).toBe(400)
  })

  test('rejects order when customerName is missing', async () => {
    const { req, res } = createMocks({ method: 'POST', body: { ...baseOrderData, customerName: undefined, cart: [{ id: '507f1f77bcf86cd799439011', quantity: 1, name: 'Goat', price: 5000 }] } })
    await orderHandler(req, res)
    expect(res._getStatusCode()).toBe(400)
  })
})