require('dotenv').config();
const express = require('express');
const http = require('http');
const connectDB = require('./config/db');
const { initSocket } = require('./config/socket');
const startLowStockWorker = require('./workers/lowStockWorker');
const { securityHeaders, corsOptions } = require('./middleware/security');
const errorHandler = require('./middleware/errorHandler');

// Route Imports
const authRoutes = require('./routes/authRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const uploadRoutes = require('./routes/uploadRoutes');

// Initialize express app
const app = express();
const server = http.createServer(app);

// 1. Establish database connection
connectDB();

// 2. Attach security headers and CORS policies
app.use(securityHeaders);
app.use(corsOptions());

// 3. Request body parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 4. API Endpoints Mapping
app.use('/api/auth', authRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/upload', uploadRoutes);

// Health check endpoint for cloud platforms (Render, Railway, AWS ALB)
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'UP',
    timestamp: new Date(),
    uptime: process.uptime()
  });
});

// 5. Fallback for undefined routes
app.use((req, res, next) => {
  res.status(404).json({ success: false, message: 'API endpoint not found' });
});

// 6. Centralized Error Handler Middleware
app.use(errorHandler);

// 7. Initialize server ports & modules
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // Start socket server (hooks up redis cluster adapter if URL is active)
    await initSocket(server);

    // Boot background workers
    startLowStockWorker();

    server.listen(PORT, () => {
      console.log(`StockPulse server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    });
  } catch (err) {
    console.error('Fatal: Server startup failed:', err.message);
    process.exit(1);
  }
};

startServer();

// Handle graceful shutdown
const shutdown = () => {
  console.log('SIGTERM/SIGINT signal received. Shutting down gracefully...');
  server.close(() => {
    console.log('HTTP and Socket server closed.');
    const mongoose = require('mongoose');
    mongoose.connection.close(false).then(() => {
      console.log('MongoDB connection closed.');
      process.exit(0);
    });
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
