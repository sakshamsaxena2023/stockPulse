const Item = require('../models/Item');
const Warehouse = require('../models/Warehouse');
const { emitInventoryUpdate } = require('../config/socket');
const { lowStockQueue } = require('../config/queue');

// Check if an item is below low-stock threshold and push alert check to BullMQ queue
const queueLowStockCheck = async (item, tenantId) => {
  if (item.quantity <= item.lowStockThreshold) {
    try {
      console.log(`Item ${item.sku} is low on stock (${item.quantity}/${item.lowStockThreshold}). Queuing alert job...`);
      await lowStockQueue.add('checkLowStock', {
        itemId: item._id.toString(),
        sku: item.sku,
        name: item.name,
        quantity: item.quantity,
        threshold: item.lowStockThreshold,
        tenantId
      }, {
        // Prevent duplicate alerts in a short window
        jobId: `lowstock-${item._id.toString()}-${item.quantity}`
      });
    } catch (err) {
      console.error('Failed to queue low stock alert job:', err.message);
    }
  }
};

// ==========================================
// WAREHOUSE CONTROLLERS
// ==========================================

// @desc    Get all warehouses for the tenant
// @route   GET /api/inventory/warehouses
// @access  Private
exports.getWarehouses = async (req, res, next) => {
  try {
    const warehouses = await Warehouse.find({ tenantId: req.tenantId });
    res.status(200).json({ success: true, count: warehouses.length, data: warehouses });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a warehouse under tenant
// @route   POST /api/inventory/warehouses
// @access  Private (Admin, Manager)
exports.createWarehouse = async (req, res, next) => {
  try {
    const { name, location } = req.body;

    if (!name || !location) {
      return res.status(400).json({ success: false, message: 'Please provide name and location' });
    }

    const warehouse = await Warehouse.create({
      name,
      location,
      tenantId: req.tenantId
    });

    res.status(201).json({ success: true, data: warehouse });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// INVENTORY CONTROLLERS
// ==========================================

// @desc    Get all items for the tenant (with optional warehouse filter and population)
// @route   GET /api/inventory/items
// @access  Private
exports.getItems = async (req, res, next) => {
  try {
    const query = { tenantId: req.tenantId };
    
    if (req.query.warehouseId) {
      query.warehouseId = req.query.warehouseId;
    }

    const items = await Item.find(query)
      .populate('warehouseId', 'name location')
      .sort({ updatedAt: -1 });

    res.status(200).json({ success: true, count: items.length, data: items });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single item details
// @route   GET /api/inventory/items/:id
// @access  Private
exports.getItemById = async (req, res, next) => {
  try {
    const item = await Item.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('warehouseId', 'name location');

    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found in this tenant scope' });
    }

    res.status(200).json({ success: true, data: item });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new inventory item
// @route   POST /api/inventory/items
// @access  Private (Admin, Manager)
exports.createItem = async (req, res, next) => {
  try {
    const { sku, name, description, quantity, lowStockThreshold, warehouseId } = req.body;

    // Verify warehouse belongs to the same tenant
    const warehouse = await Warehouse.findOne({ _id: warehouseId, tenantId: req.tenantId });
    if (!warehouse) {
      return res.status(400).json({ success: false, message: 'Invalid or unauthorized Warehouse ID' });
    }

    // Check SKU uniqueness in tenant
    const skuExists = await Item.findOne({ sku: sku.toUpperCase(), tenantId: req.tenantId });
    if (skuExists) {
      return res.status(400).json({ success: false, message: `SKU ${sku} already exists for this tenant` });
    }

    const item = await Item.create({
      sku,
      name,
      description,
      quantity: quantity || 0,
      lowStockThreshold: lowStockThreshold || 0,
      warehouseId,
      tenantId: req.tenantId,
      updatedBy: req.user._id
    });

    // Emit live real-time event to socket clients of this tenant
    emitInventoryUpdate(req.tenantId, 'inventory_created', item);

    // Queue low stock checks
    await queueLowStockCheck(item, req.tenantId);

    res.status(201).json({ success: true, data: item });
  } catch (error) {
    next(error);
  }
};

// @desc    Update an inventory item quantity / specifications
// @route   PATCH /api/inventory/items/:id
// @access  Private (Admin, Manager, Operator)
exports.updateItem = async (req, res, next) => {
  try {
    const { name, description, quantity, lowStockThreshold, warehouseId } = req.body;

    let item = await Item.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found in this tenant scope' });
    }

    if (warehouseId) {
      const warehouse = await Warehouse.findOne({ _id: warehouseId, tenantId: req.tenantId });
      if (!warehouse) {
        return res.status(400).json({ success: false, message: 'Invalid or unauthorized Warehouse ID' });
      }
      item.warehouseId = warehouseId;
    }

    if (name !== undefined) item.name = name;
    if (description !== undefined) item.description = description;
    if (quantity !== undefined) item.quantity = quantity;
    if (lowStockThreshold !== undefined) item.lowStockThreshold = lowStockThreshold;
    item.updatedBy = req.user._id;

    await item.save();

    // Populate warehouse for socket event and response
    await item.populate('warehouseId', 'name location');

    // Emit live update
    emitInventoryUpdate(req.tenantId, 'inventory_updated', item);

    // Check low stock
    await queueLowStockCheck(item, req.tenantId);

    res.status(200).json({ success: true, data: item });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete an inventory item
// @route   DELETE /api/inventory/items/:id
// @access  Private (Admin, Manager)
exports.deleteItem = async (req, res, next) => {
  try {
    const item = await Item.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found in this tenant scope' });
    }

    await Item.deleteOne({ _id: req.params.id });

    // Emit live deletion
    emitInventoryUpdate(req.tenantId, 'inventory_deleted', { id: req.params.id, sku: item.sku });

    res.status(200).json({ success: true, message: `Item with SKU ${item.sku} successfully deleted` });
  } catch (error) {
    next(error);
  }
};
