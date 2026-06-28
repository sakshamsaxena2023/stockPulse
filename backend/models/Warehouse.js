const mongoose = require('mongoose');

const WarehouseSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide a warehouse name'],
    trim: true
  },
  location: {
    type: String,
    required: [true, 'Please provide a warehouse location'],
    trim: true
  },
  tenantId: {
    type: String,
    required: [true, 'Tenant ID is required'],
    index: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Compound index to ensure warehouse names are unique within a tenant
WarehouseSchema.index({ tenantId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Warehouse', WarehouseSchema);
