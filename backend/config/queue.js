const { Queue } = require('bullmq');
const IORedis = require('ioredis'); // BullMQ internally uses ioredis or requires Redis details. We can pass URL directly or create IORedis instance.

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

// Setup Redis connection options
let connection;
try {
  // Parse REDIS_URL and configure IORedis. BullMQ takes a connection object.
  // Note: if the redis URL uses TLS (rediss://), we need to ensure tls settings are handled.
  const isTls = redisUrl.startsWith('rediss://');
  
  const connectionOptions = {
    maxRetriesPerRequest: null, // Critical requirement for BullMQ
  };
  
  if (isTls) {
    connectionOptions.tls = {
      rejectUnauthorized: false // common for Railway/Render self-signed certs
    };
  }

  // BullMQ can take an IORedis instance directly.
  const Redis = require('ioredis');
  connection = new Redis(redisUrl, connectionOptions);

  connection.on('error', (err) => {
    console.error('BullMQ Redis connection error:', err.message);
  });
} catch (err) {
  console.error('Failed to parse REDIS_URL for BullMQ connection:', err.message);
}

// Low Stock Alert Queue
const lowStockQueue = new Queue('lowStockAlerts', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000 // 5 seconds initial delay
    },
    removeOnComplete: {
      age: 3600, // keep for 1 hour
      count: 100 // keep last 100
    },
    removeOnFail: {
      age: 86400 * 7 // keep for 7 days
    }
  }
});

module.exports = {
  lowStockQueue,
  redisConnection: connection
};
