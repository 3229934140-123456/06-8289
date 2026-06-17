class CacheMiddleware {
  constructor(configManager) {
    this.configManager = configManager;
    this.cache = new Map();
    this.endpoints = [];
    this.loadConfig();
    
    configManager.on('configChanged', () => {
      this.loadConfig();
    });
  }

  loadConfig() {
    const cacheConfig = this.configManager.getCacheConfig();
    this.enabled = cacheConfig.enabled !== false;
    this.defaultTtl = cacheConfig.defaultTtl || 30000;
    this.endpoints = cacheConfig.endpoints || [];
    console.log(`[Cache] Enabled: ${this.enabled}, Endpoints: ${this.endpoints.length}`);
  }

  getCacheKey(req) {
    return `${req.method}:${req.originalUrl}`;
  }

  matchEndpoint(req) {
    const path = req.originalUrl ? req.originalUrl.split('?')[0] : req.path;
    for (const endpoint of this.endpoints) {
      if (path.startsWith(endpoint.path)) {
        if (endpoint.methods && endpoint.methods.length > 0) {
          if (endpoint.methods.includes(req.method)) {
            return endpoint;
          }
        } else {
          return endpoint;
        }
      }
    }
    return null;
  }

  get(req) {
    const endpoint = this.matchEndpoint(req);
    if (!endpoint) return null;

    const key = this.getCacheKey(req);
    const entry = this.cache.get(key);
    
    if (!entry) return null;

    const now = Date.now();
    const ttl = endpoint.ttl || this.defaultTtl;
    
    if (now - entry.timestamp > ttl) {
      this.cache.delete(key);
      return null;
    }

    return {
      status: entry.status,
      headers: entry.headers,
      body: entry.body,
      remaining: ttl - (now - entry.timestamp)
    };
  }

  set(req, status, headers, body) {
    const endpoint = this.matchEndpoint(req);
    if (!endpoint) return;

    const key = this.getCacheKey(req);
    const ttl = endpoint.ttl || this.defaultTtl;
    
    this.cache.set(key, {
      status,
      headers,
      body,
      timestamp: Date.now()
    });

    if (this.cache.size > 1000) {
      this.cleanup();
    }
  }

  cleanup() {
    const now = Date.now();
    const keys = Array.from(this.cache.keys());
    for (const key of keys) {
      const entry = this.cache.get(key);
      if (!entry || now - entry.timestamp > this.defaultTtl * 2) {
        this.cache.delete(key);
      }
    }
  }

  middleware() {
    return (req, res, next) => {
      if (!this.enabled) {
        return next();
      }

      const endpoint = this.matchEndpoint(req);
      if (!endpoint) {
        return next();
      }

      const cached = this.get(req);
      if (cached) {
        res.locals.fromCache = true;
        res.setHeader('X-Cache', 'HIT');
        res.setHeader('X-Cache-TTL', Math.ceil(cached.remaining / 1000));
        
        for (const [name, value] of Object.entries(cached.headers || {})) {
          res.setHeader(name, value);
        }
        
        return res.status(cached.status).send(cached.body);
      }

      res.setHeader('X-Cache', 'MISS');

      const originalSend = res.send;
      const originalSetHeader = res.setHeader;
      const responseHeaders = {};

      res.setHeader = function(name, value) {
        responseHeaders[name.toLowerCase()] = value;
        return originalSetHeader.call(this, name, value);
      };

      res.send = function(body) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const cacheHeaders = {};
          for (const [name, value] of Object.entries(responseHeaders)) {
            if (!name.startsWith('x-cache') && !name.startsWith('x-rate')) {
              cacheHeaders[name] = value;
            }
          }
          const ttl = endpoint.ttl || this.defaultTtl;
          this.cache.set(this.getCacheKey(req), {
            status: res.statusCode,
            headers: cacheHeaders,
            body: body,
            timestamp: Date.now()
          });
        }
        return originalSend.call(this, body);
      }.bind(this);

      next();
    };
  }

  invalidatePath(path) {
    const keys = Array.from(this.cache.keys());
    let count = 0;
    for (const key of keys) {
      if (key.includes(path)) {
        this.cache.delete(key);
        count++;
      }
    }
    return count;
  }

  clearAll() {
    const size = this.cache.size;
    this.cache.clear();
    return size;
  }

  getStats() {
    return {
      size: this.cache.size,
      endpoints: this.endpoints.length,
      enabled: this.enabled
    };
  }
}

module.exports = CacheMiddleware;
