const mongoose = require('mongoose');

let memoryServer = null;

const normalizeMongoUri = (rawUri) => {
  const uri = String(rawUri || '').trim();
  const schemeIdx = uri.indexOf('://');
  const lastAtIdx = uri.lastIndexOf('@');
  if (schemeIdx === -1 || lastAtIdx <= schemeIdx + 3) return uri;

  const userInfo = uri.slice(schemeIdx + 3, lastAtIdx);
  const colonIdx = userInfo.indexOf(':');
  if (colonIdx === -1) return uri;

  const rawUser = userInfo.slice(0, colonIdx);
  const rawPass = userInfo.slice(colonIdx + 1);
  const safeEncode = (part) => {
    try {
      return decodeURIComponent(part) === part ? encodeURIComponent(part) : part;
    } catch {
      return encodeURIComponent(part);
    }
  };

  return `${uri.slice(0, schemeIdx + 3)}${safeEncode(rawUser)}:${safeEncode(rawPass)}${uri.slice(lastAtIdx)}`;
};

const connectDB = async () => {
  // Only allow MongoMemoryServer in automated tests when explicitly requested
  if (process.env.NODE_ENV === 'test' && process.env.USE_IN_MEMORY_DB === 'true') {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const uri = memoryServer.getUri();
    const conn = await mongoose.connect(uri);
    console.log(`MongoDB Memory Server connected (test): ${conn.connection.host}`);
    return conn;
  }

  const uri =
    normalizeMongoUri(process.env.MONGO_URI) || 'mongodb://127.0.0.1:27017/kids_chaniya_choli';

  mongoose.connection.on('error', (err) => {
    console.error(`MongoDB runtime connection error: ${err.message}`);
  });

  try {
    const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (err) {
    if (err?.code === 8000 || err?.codeName === 'AtlasError') {
      console.error(
        'MongoDB Atlas authentication failed (code 8000): verify the database username, password, and IP access list in MongoDB Atlas match backend/.env MONGO_URI.'
      );
    } else {
      console.error(`MongoDB connection failed: ${err.message}`);
    }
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
