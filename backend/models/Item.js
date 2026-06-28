const mongoose = require('mongoose');

const ItemSchema = new mongoose.Schema({
  sku: {
    type: String,
    required: [true, 'Please provide an SKU identifier'],
    trim: true,
    uppercase: true
  },
  name: {
    type: String,
    required: [true, 'Please provide an item name'],
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [0, 'Quantity cannot be negative'],
    default: 0
  },
  lowStockThreshold: {
    type: Number,
    required: [true, 'Low stock threshold is required'],
    min: [0, 'Threshold cannot be negative'],
    default: 10
  },
  warehouseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Warehouse',
    required: [true, 'Warehouse assignment is required'],
    index: true
  },
  tenantId: {
    type: String,
    required: [true, 'Tenant ID is required'],
    index: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Compound index to ensure SKU is unique within a tenant
ItemSchema.index({ tenantId: 1, sku: 1 }, { unique: true });

module.exports = mongoose.model('Item', ItemSchema);
