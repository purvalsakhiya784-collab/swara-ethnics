const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

let memoryServer = null;

const connectDB = async () => {
  if (process.env.USE_LOCAL_MONGO_DATA === 'true') {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const dbPath = path.join(__dirname, '..', '.mongodb-data');
    if (!fs.existsSync(dbPath)) {
      fs.mkdirSync(dbPath, { recursive: true });
    }
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'swara_ethnics',
        dbPath,
        storageEngine: 'wiredTiger',
      },
    });
    const uri = memoryServer.getUri();
    const conn = await mongoose.connect(uri);
    console.log(`Local persistent MongoDB connected: ${conn.connection.host}`);
    return conn;
  }

  if (process.env.USE_IN_MEMORY_DB === 'true') {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const uri = memoryServer.getUri();
    const conn = await mongoose.connect(uri);
    console.log(`MongoDB Memory Server connected: ${conn.connection.host}`);
    return conn;
  }

  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/kids_chaniya_choli';
  try {
    const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (err) {
    console.error(`MongoDB connection failed: ${err.message}`);
    throw err;
  }
};

const disconnectDB = async () => {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
};

module.exports = { connectDB, disconnectDB };
