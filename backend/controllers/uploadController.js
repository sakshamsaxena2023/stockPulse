const fs = require('fs');
const path = require('path');
const csv = require('fast-csv');
const Item = require('../models/Item');
const Warehouse = require('../models/Warehouse');
const { emitInventoryUpdate } = require('../config/socket');

// Helper to delete a file safely
const cleanFile = async (filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
      console.log(`Successfully deleted temp file: ${filePath}`);
    }
  } catch (err) {
    console.error(`Error deleting temp file ${filePath}:`, err.message);
  }
};

// @desc    Upload inventory items in bulk via CSV
// @route   POST /api/upload/csv
// @access  Private (Admin, Manager)
exports.uploadCSV = async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Please upload a CSV file' });
  }

  const filePath = req.file.path;
  console.log(`Starting bulk ingestion for tenant ${req.tenantId} from: ${filePath}`);

  const bulkOps = [];
  const errors = [];
  let rowCount = 0;
  let successCount = 0;

  try {
    // 1. Fetch all warehouses for this tenant to build a memory map (avoids query-in-loop performance hit)
    const warehouses = await Warehouse.find({ tenantId: req.tenantId });
    const warehouseMap = {}; // Maps warehouse name (lowercase) and warehouse ID string to warehouse ID Object
    warehouses.forEach(w => {
      warehouseMap[w.name.toLowerCase()] = w._id;
      warehouseMap[w._id.toString()] = w._id;
    });

    // 2. Open stream & parse CSV
    const stream = fs.createReadStream(filePath);
    
    const parser = csv.parse({ headers: true, trim: true })
      .on('data', (row) => {
        rowCount++;
        
        const sku = row.sku || row.SKU;
        const name = row.name || row.Name;
        const description = row.description || row.Description || '';
        const quantity = parseInt(row.quantity || row.Quantity || '0', 10);
        const lowStockThreshold = parseInt(row.lowStockThreshold || row.Threshold || '10', 10);
        const warehouseKey = row.warehouse || row.warehouseId || row.Warehouse || '';

        // Validations
        if (!sku) {
          errors.push({ rowCount, error: 'SKU is missing' });
          return;
        }
        if (!name) {
          errors.push({ rowCount, error: `SKU ${sku}: Name is missing` });
          return;
        }
        if (isNaN(quantity) || quantity < 0) {
          errors.push({ rowCount, error: `SKU ${sku}: Quantity must be a positive number` });
          return;
        }
        if (isNaN(lowStockThreshold) || lowStockThreshold < 0) {
          errors.push({ rowCount, error: `SKU ${sku}: Low stock threshold must be a positive number` });
          return;
        }

        // Match warehouse
        const resolvedWarehouseId = warehouseMap[warehouseKey.toLowerCase()];
        if (!resolvedWarehouseId) {
          errors.push({ rowCount, error: `SKU ${sku}: Warehouse "${warehouseKey}" not found or unauthorized` });
          return;
        }

        // Prepare bulk upsert operations
        bulkOps.push({
          updateOne: {
            filter: { tenantId: req.tenantId, sku: sku.toUpperCase() },
            update: {
              $set: {
                sku: sku.toUpperCase(),
                name,
                description,
                quantity,
                lowStockThreshold,
                warehouseId: resolvedWarehouseId,
                updatedBy: req.user._id,
                updatedAt: new Date()
              },
              $setOnInsert: {
                createdAt: new Date()
              }
            },
            upsert: true
          }
        });
        successCount++;
      });

    // We'll wrap the stream finish in a Promise
    await new Promise((resolve, reject) => {
      stream.pipe(parser)
        .on('end', resolve)
        .on('error', reject);
    });

    // 3. Perform Bulk Write in MongoDB
    if (bulkOps.length > 0) {
      console.log(`Writing ${bulkOps.length} bulk records to database...`);
      // MongoDB BulkWrite executes up to 1000 ops in parallel by default, but handles batch sizes smoothly
      await Item.bulkWrite(bulkOps);
    }

    // 4. Emit live update event
    emitInventoryUpdate(req.tenantId, 'inventory_bulk_uploaded', {
      successCount,
      totalCount: rowCount,
      errorsCount: errors.length
    });

    res.status(200).json({
      success: true,
      message: `Bulk CSV ingestion finished. Checked ${rowCount} records.`,
      recordsProcessed: successCount,
      failures: errors.length,
      errors
    });

  } catch (error) {
    console.error('Error during bulk CSV parsing / database write:', error);
    next(error);
  } finally {
    // 5. CRITICAL: Clean up/delete the uploaded file immediately to prevent disk space exhaustion
    await cleanFile(filePath);
  }
};
