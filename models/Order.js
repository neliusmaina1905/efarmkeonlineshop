// models/Order.js
import mongoose from 'mongoose'

// Cart item sub-schema
const CartItemSchema = new mongoose.Schema(
  {
    id:       { type: String, required: true },
    name:     { type: String, required: true },
    gender:   { type: String, default: null },
    ageRange: { type: String, default: null },
    price:    { type: Number, required: true },
    image:    { type: String, default: '' },
    quantity: { type: Number, required: true },
  },
  { _id: false }
)

const CashMetaSchema = new mongoose.Schema(
  {
    note:        { type: String, default: '' },
    collectedAt: { type: Date },
  },
  { _id: false }
)

const TransportMetaSchema = new mongoose.Schema(
  {
    hub: String,
    hops: Number,
    lorries: Number,
    perLorry: Number,
    minRequired: Number,
  },
  { _id: false }
)

const OrderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    // ✅ IMPORTANT: do NOT store null before STK (missing field avoids unique conflicts)
    tracking: { type: String, default: undefined },

    customerName: { type: String, required: true },
    phone:        { type: String, required: true },

    county:       { type: String, required: true },
    constituency: { type: String, required: true },
    ward:         { type: String, required: true },
    town:         { type: String, default: '' },
    address:      { type: String, default: '' },

    cart:     { type: [CartItemSchema], default: [] },
    placedAt: { type: Date, default: Date.now },

    total:   { type: Number, required: true },
    paid:    { type: Number, required: true, default: 0 },
    balance: { type: Number, required: true, default: 0 },

    paidAt:  { type: Date },
    receipt: { type: String },

    // order-level reservation expiry
    reservedUntil: { type: Date, default: null },

    // idempotency flag so callback retries never double-decrement stock
    inventoryDeducted: { type: Boolean, default: false, index: true },

    paymentMethod: {
      type: String,
      enum: ['mpesa', 'link', 'cash'],
      required: true,
    },
    cashMeta:      { type: CashMetaSchema, default: undefined },
    transportMeta: { type: TransportMetaSchema, default: undefined },

    status: {
      type: String,
      enum: [
        'pending',
        'partial',
        'paid',
        'packed',
        'out_for_delivery',
        'delivered',
        'failed',
        'cancelled',
        'needs_review',
      ],
      default: 'pending',
    },

    failedReason: { type: String, default: '' },
  },
  { timestamps: true }
)

// ✅ Enforce uniqueness ONLY when tracking is a real string (e.g., CheckoutRequestID)
OrderSchema.index(
  { tracking: 1 },
  {
    unique: true,
    partialFilterExpression: { tracking: { $type: 'string' } },
  }
)

export default mongoose.models.Order || mongoose.model('Order', OrderSchema)
