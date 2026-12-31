require('dotenv').config();
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { connectDB } = require('./config/db');
const { initSocket } = require('./socket');
const User = require('./models/User');
const { seedDatabase } = require('./utils/seedData');
const { logSmtpStartupDiagnostic } = require('./utils/emailService');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const orderRoutes = require('./routes/orderRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const wishlistRoutes = require('./routes/wishlistRoutes');
const reelRoutes = require('./routes/reelRoutes');
const heroBannerRoutes = require('./routes/heroBannerRoutes');
const adminRoutes = require('./routes/adminRoutes');
const termsRoutes = require('./routes/termsRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const adRoutes = require('./routes/adRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const createApp = () => {
  const app = express();
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  const configuredOrigins = process.env.CLIENT_URL
    ? process.env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          configuredOrigins.includes(origin) ||
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
          /^https:\/\/[a-z0-9-]+\.ngrok(-free)?\.(dev|io|app)$/i.test(origin) ||
          /^http:\/\/192\.168\.\d+\.\d+(:\d+)?$/i.test(origin)
        ) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/wishlist', wishlistRoutes);
  app.use('/api/reels', reelRoutes);
  app.use('/api/hero-banners', heroBannerRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/terms', termsRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/ads', adRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
};

const startServer = async () => {
  await connectDB();
  const userCount = await User.countDocuments();
  if (userCount === 0) {
    const { productsCount } = await seedDatabase({ silent: true });
    console.log(`Initialized empty DB with ${productsCount} products & demo accounts.`);
  }
  const app = createApp();
  const server = http.createServer(app);
  initSocket(server);
  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () => {
    const authRegistered = (authRoutes?.stack || [])
      .filter((layer) => layer.route?.path)
      .map((layer) => `${Object.keys(layer.route.methods).join(',').toUpperCase()} /api/auth${layer.route.path}`);
    console.log(`Server running on port ${PORT}`);
    console.info('[Startup] Auth routes:', authRegistered.join(' | '));
    logSmtpStartupDiagnostic();
  });
};

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { createApp, startServer };
