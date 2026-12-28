const buckets = new Map();

const createRateLimiter = ({
  keyPrefix = 'rl',
  windowMs = 15 * 60 * 1000,
  max = 20,
  message = 'Too many requests. Please try again later.',
} = {}) => {
  return (req, res, next) => {
    const ip =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key) || [];
    const recent = existing.filter((ts) => now - ts < windowMs);

    if (recent.length >= max) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((recent[0] + windowMs - now) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        message,
        retryAfterSeconds,
      });
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
};

const resetRateLimitersForTests = () => {
  buckets.clear();
};

module.exports = {
  createRateLimiter,
  resetRateLimitersForTests,
};
