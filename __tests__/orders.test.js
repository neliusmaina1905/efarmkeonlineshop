// orders API stock validation tests
import { createMocks } from 'node-mocks-http'

jest.mock('../lib/mongodb', () => jest.fn().mockResolvedValue(true))

jest.mock('../models/Product', () => ({
  findById: jest.fn(),
}))

jest.mock('../models/Order', () => ({
  create: jest.fn(),
  find: jest.fn(),
}))

import handler from '../pages/api/orders/index'
import Product from '../models/Product'
import Order from '../models/Order'

const baseOrder = {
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

const mockProduct = (quantity) => {
  Product.findById.mockReturnValue({
    select: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        quantity,
        sold: false,
        approved: true,
      }),
    }),
  })
}

describe('POST /api/orders - cart stock validation', () => {
  beforeEach(() => jest.clearAllMocks())

  test('rejects cart when duplicate product entries exceed available stock', async () => {
    mockProduct(5)

    const { req, res } = createMocks({
      method: 'POST',
      body: {
        ...baseOrder,
        cart: [
          { id: '507f1f77bcf86cd799439011', quantity: 4, name: 'Goat', price: 5000 },
          { id: '507f1f77bcf86cd799439011', quantity: 4, name: 'Goat', price: 5000 },
        ],
      },
    })

    await handler(req, res)

    expect(res._getStatusCode()).toBe(409)
    expect(JSON.parse(res._getData()).error).toMatch(/out of stock/i)
  })

  test('accepts cart when duplicate product entries are within available stock', async () => {
    mockProduct(10)
    Order.create.mockResolvedValue({ _id: 'order123', ...baseOrder })

    const { req, res } = createMocks({
      method: 'POST',
      body: {
        ...baseOrder,
        cart: [
          { id: '507f1f77bcf86cd799439011', quantity: 3, name: 'Goat', price: 5000 },
          { id: '507f1f77bcf86cd799439011', quantity: 3, name: 'Goat', price: 5000 },
        ],
      },
    })

    await handler(req, res)

    expect(res._getStatusCode()).toBe(201)
  })

  test('rejects cart when single product quantity exceeds available stock', async () => {
    mockProduct(3)

    const { req, res } = createMocks({
      method: 'POST',
      body: {
        ...baseOrder,
        cart: [
          { id: '507f1f77bcf86cd799439011', quantity: 5, name: 'Goat', price: 5000 },
        ],
      },
    })

    await handler(req, res)

    expect(res._getStatusCode()).toBe(409)
    expect(JSON.parse(res._getData()).error).toMatch(/out of stock/i)
  })

  test('accepts cart when single product quantity is within available stock', async () => {
    mockProduct(10)
    Order.create.mockResolvedValue({ _id: 'order123', ...baseOrder })

    const { req, res } = createMocks({
      method: 'POST',
      body: {
        ...baseOrder,
        cart: [
          { id: '507f1f77bcf86cd799439011', quantity: 5, name: 'Goat', price: 5000 },
        ],
      },
    })

    await handler(req, res)

    expect(res._getStatusCode()).toBe(201)
  })

  test('rejects cart with three duplicate entries that together exceed stock', async () => {
    mockProduct(5)

    const { req, res } = createMocks({
      method: 'POST',
      body: {
        ...baseOrder,
        cart: [
          { id: '507f1f77bcf86cd799439011', quantity: 2, name: 'Goat', price: 5000 },
          { id: '507f1f77bcf86cd799439011', quantity: 2, name: 'Goat', price: 5000 },
          { id: '507f1f77bcf86cd799439011', quantity: 2, name: 'Goat', price: 5000 },
        ],
      },
    })

    await handler(req, res)

    expect(res._getStatusCode()).toBe(409)
    expect(JSON.parse(res._getData()).error).toMatch(/out of stock/i)
  })

  test('rejects order when cart is empty', async () => {
    const { req, res } = createMocks({
      method: 'POST',
      body: {
        ...baseOrder,
        cart: [],
      },
    })

    await handler(req, res)

    expect(res._getStatusCode()).toBe(400)
  })

  test('rejects order when customerName is missing', async () => {
    const { req, res } = createMocks({
      method: 'POST',
      body: {
        ...baseOrder,
        customerName: undefined,
        cart: [
          { id: '507f1f77bcf86cd799439011', quantity: 1, name: 'Goat', price: 5000 },
        ],
      },
    })

    await handler(req, res)

    expect(res._getStatusCode()).toBe(400)
  })
})