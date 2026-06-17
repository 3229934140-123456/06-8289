class RateLimitMiddleware {
  constructor(configManager) {
    this.configManager = configManager;
    this.requests = new Map();
    this.loadConfig();
    
    configManager.on('configChanged', () => {
      this.loadConfig();
    });
  }

  loadConfig() {
    const rlConfig = this.configManager.getRateLimitConfig();
    this.enabled = rlConfig.enabled !== false;
    this.windowMs = rlConfig.windowMs || 60000;
    this.maxRequests = rlConfig.maxRequests || 100;
    this.perApiKey = rlConfig.perApiKey !== false;
    
    this.requests.clear();
    console.log(`[RateLimit] Enabled: ${this.enabled}, Window: ${this.windowMs}ms, Max: ${this.maxRequests}`);
  }

  getKey(req) {
    if (this.perApiKey && req.apiKey) {
      return `key:${req.apiKey}`;
    }
    return `ip:${req.ip}`;
  }

  getRemaining(key) {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    
    let timestamps = this.requests.get(key) || [];
    timestamps = timestamps.filter(t => t > windowStart);
    this.requests.set(key, timestamps);
    
    return {
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      count: timestamps.length,
      timestamps
    };
  }

  middleware() {
    return (req, res, next) => {
      if (!this.enabled) {
        return next();
      }

      const key = this.getKey(req);
      const now = Date.now();
      const info = this.getRemaining(key);

      if (info.count >= this.maxRequests) {
        const oldest = info.timestamps[0];
        const retryAfter = Math.ceil((oldest + this.windowMs - now) / 1000);
        
        res.setHeader('X-RateLimit-Limit', this.maxRequests);
        res.setHeader('X-RateLimit-Remaining', 0);
        res.setHeader('X-RateLimit-Reset', Math.ceil((oldest + this.windowMs) / 1000));
        res.setHeader('Retry-After', retryAfter);
        
        return res.status(429).json({
          error: 'Too Many Requests',
          message: 'Rate limit exceeded',
          retryAfter: retryAfter
        });
      }

      info.timestamps.push(now);
      this.requests.set(key, info.timestamps);

      res.setHeader('X-RateLimit-Limit', this.maxRequests);
      res.setHeader('X-RateLimit-Remaining', info.remaining);
      res.setHeader('X-RateLimit-Reset', Math.ceil((now + this.windowMs) / 1000));

      next();
    };
  }

  resetKey(key) {
    this.requests.delete(key);
  }

  resetAll() {
    this.requests.clear();
  }
}

module.exports = RateLimitMiddleware;
