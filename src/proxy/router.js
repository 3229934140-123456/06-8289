const { createProxyMiddleware } = require('http-proxy-middleware');
const http = require('http');

class Router {
  constructor(configManager, cacheMiddleware) {
    this.configManager = configManager;
    this.cacheMiddleware = cacheMiddleware;
    this.routes = [];
    this.proxies = new Map();
    this.loadRoutes();
    
    configManager.on('configChanged', () => {
      this.loadRoutes();
    });
  }

  loadRoutes() {
    const routes = this.configManager.getRoutes();
    this.routes = routes || [];
    
    const newIds = new Set(this.routes.map(r => r.id));
    
    for (const [id] of this.proxies) {
      if (!newIds.has(id)) {
        this.proxies.delete(id);
      }
    }

    for (const route of this.routes) {
      this.createProxy(route);
    }
    
    console.log(`[Router] Loaded ${this.routes.length} routes`);
  }

  createProxy(route) {
    const cacheMiddleware = this.cacheMiddleware;
    
    const options = {
      target: route.target,
      changeOrigin: true,
      pathRewrite: {},
      selfHandleResponse: true,
      onProxyReq: (proxyReq, req, res) => {
        if (route.headers) {
          for (const [name, value] of Object.entries(route.headers)) {
            proxyReq.setHeader(name, value);
          }
        }
        
        if (req.caller) {
          proxyReq.setHeader('X-Caller', req.caller);
        }
      },
      onProxyRes: (proxyRes, req, res) => {
        res.locals.routeId = route.id;
        
        const chunks = [];
        proxyRes.on('data', (chunk) => chunks.push(chunk));
        proxyRes.on('end', () => {
          const body = Buffer.concat(chunks);
          
          if (!res.headersSent) {
            for (const [name, value] of Object.entries(proxyRes.headers)) {
              if (name.toLowerCase() !== 'transfer-encoding' && name.toLowerCase() !== 'connection') {
                res.setHeader(name, value);
              }
            }
            res.status(proxyRes.statusCode);
          }
          
          if (cacheMiddleware && cacheMiddleware.enabled && 
              req.method === 'GET' && 
              proxyRes.statusCode >= 200 && 
              proxyRes.statusCode < 300) {
            const endpoint = cacheMiddleware.matchEndpoint(req);
            if (endpoint) {
              const headers = {};
              for (const [name, value] of Object.entries(proxyRes.headers)) {
                if (name.toLowerCase() !== 'transfer-encoding' && name.toLowerCase() !== 'connection') {
                  headers[name] = value;
                }
              }
              cacheMiddleware.set(req, proxyRes.statusCode, headers, body.toString('utf8'));
            }
          }
          
          res.send(body);
        });
      },
      onError: (err, req, res) => {
        console.error(`[Router] Proxy error for route ${route.id}:`, err.message);
        if (!res.headersSent) {
          res.status(502).json({
            error: 'Bad Gateway',
            message: 'Upstream service unavailable',
            route: route.id
          });
        }
      }
    };

    if (route.stripPrefix) {
      const prefix = route.path;
      options.pathRewrite = {
        [`^${prefix}`]: ''
      };
    }

    const proxy = createProxyMiddleware(options);
    this.proxies.set(route.id, proxy);
  }

  matchRoute(path) {
    for (const route of this.routes) {
      if (path.startsWith(route.path)) {
        return route;
      }
    }
    return null;
  }

  handler() {
    return (req, res, next) => {
      const route = this.matchRoute(req.path);
      
      if (!route) {
        return res.status(404).json({
          error: 'Not Found',
          message: 'No matching route found',
          path: req.path
        });
      }

      if (this.cacheMiddleware && this.cacheMiddleware.enabled) {
        const endpoint = this.cacheMiddleware.matchEndpoint(req);
        if (endpoint && req.method === 'GET') {
          const cached = this.cacheMiddleware.get(req);
          if (cached) {
            res.locals.fromCache = true;
            res.locals.routeId = route.id;
            res.setHeader('X-Cache', 'HIT');
            res.setHeader('X-Cache-TTL', Math.ceil(cached.remaining / 1000));
            
            for (const [name, value] of Object.entries(cached.headers || {})) {
              if (name.toLowerCase() !== 'transfer-encoding') {
                res.setHeader(name, value);
              }
            }
            
            return res.status(cached.status).send(cached.body);
          }
        }
      }

      const proxy = this.proxies.get(route.id);
      if (proxy) {
        res.setHeader('X-Cache', 'MISS');
        proxy(req, res, next);
      } else {
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Proxy not configured'
        });
      }
    };
  }

  getRoutes() {
    return this.routes;
  }
}

module.exports = Router;
