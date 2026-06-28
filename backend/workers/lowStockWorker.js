const { Worker } = require('bullmq');
const { redisConnection } = require('../config/queue');

const startLowStockWorker = () => {
  if (!redisConnection) {
    console.warn('BullMQ Worker not started: Redis connection is unavailable.');
    return null;
  }

  const worker = new Worker('lowStockAlerts', async (job) => {
    const { itemId, sku, name, quantity, threshold, tenantId } = job.data;
    
    console.log(`[WORKER ALERT] Processing low-stock alert job ${job.id}`);
    
    // Simulate complex production alerting workflow (e.g. sending alert email/slack/pagerduty notification)
    console.log(`
      ======================================================
      ⚠️  LOW STOCK ALERT TRIGGERED ⚠️
      ------------------------------------------------------
      Tenant Workspace ID : ${tenantId}
      Item ID             : ${itemId}
      SKU Identifier      : ${sku}
      Product Name        : ${name}
      Current Stock Level : ${quantity}
      Safety Threshold    : ${threshold}
      Status              : Critical Re-order Recommended!
      ======================================================
    `);

    // Mock successful async operation
    await new Promise((resolve) => setTimeout(resolve, 500));
    
    return { success: true, alertedSku: sku };
  }, {
    connection: redisConnection,
    concurrency: 5 // Process up to 5 jobs concurrently
  });

  worker.on('completed', (job) => {
    console.log(`Low Stock Worker: Alert job ${job.id} completed successfully.`);
  });

  worker.on('failed', (job, err) => {
    console.error(`Low Stock Worker: Alert job ${job.id} failed with error:`, err.message);
  });

  console.log('BullMQ Low-Stock Background Worker started successfully.');
  return worker;
};

module.exports = startLowStockWorker;
