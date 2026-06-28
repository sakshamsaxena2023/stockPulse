const { Server } = require('socket.io');
const { createClient } = require('redis');
const { createAdapter } = require('@socket.io/redis-adapter');

let ioInstance = null;

const initSocket = async (server) => {
  const allowedOrigins = process.env.CORS_ALLOWED_ORIGINS
    ? process.env.CORS_ALLOWED_ORIGINS.split(',')
    : ['http://localhost:5173'];

  const io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps, curl, or sockets)
        if (!origin || allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV !== 'production') {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS Policy (Socket.io)'));
        }
      },
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      credentials: true
    },
    pingTimeout: 60000,
    pingInterval: 25000
  });

  const redisUrl = process.env.REDIS_URL;
  if (redisUrl) {
    try {
      console.log('Initializing Redis Adapter for Socket.io...');
      const pubClient = createClient({ url: redisUrl });
      const subClient = pubClient.duplicate();

      pubClient.on('error', (err) => console.error('Redis PubClient Error:', err));
      subClient.on('error', (err) => console.error('Redis SubClient Error:', err));

      await Promise.all([pubClient.connect(), subClient.connect()]);
      
      io.adapter(createAdapter(pubClient, subClient));
      console.log('Socket.io Redis Adapter successfully attached.');
    } catch (err) {
      console.error('Failed to initialize Redis Adapter for Socket.io, falling back to in-memory adapter:', err.message);
    }
  } else {
    console.log('No REDIS_URL provided. Running Socket.io with in-memory adapter.');
  }

  // Socket Connection Handlers
  io.on('connection', (socket) => {
    console.log(`Socket Client Connected: ${socket.id}`);

    // Allow user to join a tenant-specific room for isolated updates
    socket.on('joinTenant', (tenantId) => {
      if (tenantId) {
        socket.join(`tenant:${tenantId}`);
        console.log(`Client ${socket.id} joined room: tenant:${tenantId}`);
      }
    });

    socket.on('disconnect', () => {
      console.log(`Socket Client Disconnected: ${socket.id}`);
    });
  });

  ioInstance = io;
  return io;
};

const getIO = () => {
  if (!ioInstance) {
    throw new Error('Socket.io not initialized! Call initSocket first.');
  }
  return ioInstance;
};

// Utility to emit inventory updates safely to a specific tenant room
const emitInventoryUpdate = (tenantId, event, data) => {
  try {
    const io = getIO();
    io.to(`tenant:${tenantId}`).emit(event, data);
  } catch (err) {
    console.warn('Could not emit socket event (socket.io might not be running):', err.message);
  }
};

module.exports = {
  initSocket,
  getIO,
  emitInventoryUpdate
};
