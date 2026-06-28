const express = require('express');
const {
  getWarehouses,
  createWarehouse,
  getItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem
} = require('../controllers/inventoryController');
const { protect, authorize } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/security');

const router = express.Router();

// Warehouse Routes
router.route('/warehouses')
  .get(protect, getWarehouses)
  .post(protect, authorize('admin', 'manager'), createWarehouse);

// Inventory Item Routes
router.route('/items')
  .get(protect, getItems)
  .post(protect, authorize('admin', 'manager'), apiLimiter, createItem);

router.route('/items/:id')
  .get(protect, getItemById)
  .patch(protect, authorize('admin', 'manager', 'operator'), updateItem)
  .delete(protect, authorize('admin', 'manager'), deleteItem);

module.exports = router;
