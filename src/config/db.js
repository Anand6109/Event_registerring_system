const mongoose = require('mongoose');

/**
 * Connect to MongoDB using the provided URI or MONGODB_URI env var.
 */
async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error('MONGODB_URI is not defined');
  }
  const conn = await mongoose.connect(uri);
  return conn;
}

module.exports = { connectDB };
