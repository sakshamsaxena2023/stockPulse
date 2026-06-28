const mongoose = require('mongoose');

const connectDB = async () => {
  const connUri = process.env.MONGODB_URI;
  if (!connUri) {
    console.error('Error: MONGODB_URI is not defined in environment variables.');
    process.exit(1);
  }

  // Production-level pooling and timeout configurations
  const options = {
    maxPoolSize: 50,             // Maintain up to 50 socket connections
    minPoolSize: 10,             // Maintain at least 10 socket connections
    socketTimeoutMS: 45000,      // Close sockets after 45 seconds of inactivity
    serverSelectionTimeoutMS: 5000, // Keep trying to connect for 5 seconds
    heartbeatFrequencyMS: 10000  // Send heartbeats every 10 seconds to check connection
  };

  try {
    const conn = await mongoose.connect(connUri, options);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Database connection error: ${error.message}`);
    // Wait for 5 seconds before retrying to prevent thrashing
    setTimeout(connectDB, 5000);
  }
};

// Monitor mongoose connection events
mongoose.connection.on('disconnected', () => {
  console.warn('MongoDB disconnected. Retrying connection...');
});

mongoose.connection.on('error', (err) => {
  console.error(`MongoDB connection error event: ${err}`);
});

mongoose.connection.on('reconnected', () => {
  console.log('MongoDB successfully reconnected.');
});

module.exports = connectDB;
