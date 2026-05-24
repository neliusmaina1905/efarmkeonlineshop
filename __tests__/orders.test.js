import { createMocks } from 'node-mocks-http'
import orderHandler from '../pages/api/orders/index'
import ProductModel from '../models/Product'
import OrderModel from '../models/Order'

jest.mock('../lib/mongodb', () => jest.fn().mockResolvedValue(true))
jest.mock('../models/Product', () => ({ __esModule: true, default: { findById: jest.fn() } }))
jest.mock('../models/Order', () => ({ __esModule: true, default: { create: jest.fn(), find: jest.fn() } }))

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