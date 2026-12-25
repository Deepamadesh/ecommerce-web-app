const mongoose = require('mongoose');

let cachedPromise = null;

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/shopease';
  if (!cachedPromise) {
    cachedPromise = mongoose.connect(uri, {
      bufferCommands: false
    }).then((conn) => {
      console.log(`MongoDB connected: ${conn.connection.host}`);
      return conn;
    }).catch((err) => {
      cachedPromise = null;
      console.error('MongoDB connection error:', err.message);
      throw err;
    });
  }
  return cachedPromise;
}

module.exports = connectDB;
