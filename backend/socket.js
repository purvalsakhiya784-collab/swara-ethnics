const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const UserSession = require('./models/UserSession');

let ioInstance = null;

const isAllowedOrigin = (origin, configuredOrigins) => {
  if (!origin) return true;
  if (
    configuredOrigins.includes(origin) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    /^https:\/\/[a-z0-9-]+\.ngrok(-free)?\.(dev|io|app)$/i.test(origin) ||
    /^http:\/\/192\.168\.\d+\.\d+(:\d+)?$/i.test(origin)
  ) {
    return true;
  }
  return false;
};

const initSocket = (httpServer) => {
  const configuredOrigins = process.env.CLIENT_URL
    ? process.env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin, configuredOrigins)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization || '';
      const rawToken =
        socket.handshake.auth?.token ||
        (authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : '');

      if (!rawToken) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id name email role isActive tokenVersion');

      if (!user || user.isActive === false) {
        return next(new Error('Account not found or inactive'));
      }
      if (decoded.tv !== undefined && decoded.tv !== (user.tokenVersion || 0)) {
        return next(new Error('Session expired'));
      }
      if (decoded.sid) {
        const session = await UserSession.findOne({ sessionId: decoded.sid });
        if (
          !session ||
          String(session.userId) !== String(user._id) ||
          session.revokedAt ||
          !session.expiresAt ||
          new Date(session.expiresAt) <= new Date()
        ) {
          return next(new Error('Session expired'));
        }
      }

      socket.user = user;
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userId = String(socket.user._id);
    socket.join(`user:${userId}`);

    if (socket.user.role === 'admin') {
      socket.join('admins');
    }

    socket.on('disconnect', () => {});
  });

  return ioInstance;
};

const getIO = () => ioInstance;

const emitToAdmins = (event, payload) => {
  if (!ioInstance) return;
  ioInstance.to('admins').emit(event, payload);
};

const emitToUser = (userId, event, payload) => {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(event, payload);
};

module.exports = {
  initSocket,
  getIO,
  emitToAdmins,
  emitToUser,
};
