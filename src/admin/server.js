const express = require('express');
const cors = require('cors');
const path = require('path');

class AdminServer {
  constructor(configManager, gateways) {
    this.configManager = configManager;
    this.gateways = gateways || {};
    this.app = express();
    this.port = this.configManager.getGatewayConfig().adminPort || 3001;
    this.setupMiddleware();
    this.setupRoutes();
    this.setupStatic();
  }

  setupMiddleware() {
    this.app.use(cors());
    this.app.use(express.json());
  }

  setupStatic() {
    const adminUiPath = path.join(__dirname, '../../admin');
    this.app.use(express.static(adminUiPath));
  }

  setupRoutes() {
    const router = express.Router();

    router.get('/config', (req, res) => {
      res.json({
        success: true,
        data: this.configManager.getConfig()
      });
    });

    router.put('/config', (req, res) => {
      const newConfig = req.body;
      const success = this.configManager.updateConfig(newConfig);
      
      if (success) {
        res.json({
          success: true,
          message: 'Configuration updated successfully',
          data: this.configManager.getConfig()
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to update configuration'
        });
      }
    });

    router.get('/routes', (req, res) => {
      res.json({
        success: true,
        data: this.configManager.getRoutes()
      });
    });

    router.post('/routes', (req, res) => {
      const config = this.configManager.getConfig();
      const newRoute = {
        id: `route-${Date.now()}`,
        ...req.body
      };
      
      config.routes = config.routes || [];
      config.routes.push(newRoute);
      
      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.status(201).json({
          success: true,
          message: 'Route created successfully',
          data: newRoute
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to create route'
        });
      }
    });

    router.put('/routes/:id', (req, res) => {
      const config = this.configManager.getConfig();
      const routeIndex = (config.routes || []).findIndex(r => r.id === req.params.id);
      
      if (routeIndex === -1) {
        return res.status(404).json({
          success: false,
          message: 'Route not found'
        });
      }

      config.routes[routeIndex] = {
        ...config.routes[routeIndex],
        ...req.body,
        id: req.params.id
      };

      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.json({
          success: true,
          message: 'Route updated successfully',
          data: config.routes[routeIndex]
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to update route'
        });
      }
    });

    router.delete('/routes/:id', (req, res) => {
      const config = this.configManager.getConfig();
      const routeIndex = (config.routes || []).findIndex(r => r.id === req.params.id);
      
      if (routeIndex === -1) {
        return res.status(404).json({
          success: false,
          message: 'Route not found'
        });
      }

      config.routes.splice(routeIndex, 1);
      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.json({
          success: true,
          message: 'Route deleted successfully'
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to delete route'
        });
      }
    });

    router.get('/apikeys', (req, res) => {
      const authConfig = this.configManager.getAuthConfig();
      const apiKeys = (authConfig.apiKeys || []).map(key => ({
        key: key.key,
        caller: key.caller,
        enabled: key.enabled !== false
      }));
      
      res.json({
        success: true,
        data: apiKeys
      });
    });

    router.post('/apikeys', (req, res) => {
      const config = this.configManager.getConfig();
      const { key, caller, enabled } = req.body;
      
      if (!key || !caller) {
        return res.status(400).json({
          success: false,
          message: 'Key and caller are required'
        });
      }

      config.auth = config.auth || {};
      config.auth.apiKeys = config.auth.apiKeys || [];
      
      const existing = config.auth.apiKeys.find(k => k.key === key);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'API key already exists'
        });
      }

      config.auth.apiKeys.push({
        key,
        caller,
        enabled: enabled !== false
      });

      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.status(201).json({
          success: true,
          message: 'API key created successfully',
          data: { key, caller, enabled: enabled !== false }
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to create API key'
        });
      }
    });

    router.put('/apikeys/:key', (req, res) => {
      const config = this.configManager.getConfig();
      config.auth = config.auth || {};
      config.auth.apiKeys = config.auth.apiKeys || [];
      
      const keyIndex = config.auth.apiKeys.findIndex(k => k.key === req.params.key);
      
      if (keyIndex === -1) {
        return res.status(404).json({
          success: false,
          message: 'API key not found'
        });
      }

      config.auth.apiKeys[keyIndex] = {
        ...config.auth.apiKeys[keyIndex],
        ...req.body,
        key: req.params.key
      };

      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.json({
          success: true,
          message: 'API key updated successfully',
          data: config.auth.apiKeys[keyIndex]
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to update API key'
        });
      }
    });

    router.delete('/apikeys/:key', (req, res) => {
      const config = this.configManager.getConfig();
      config.auth = config.auth || {};
      config.auth.apiKeys = config.auth.apiKeys || [];
      
      const keyIndex = config.auth.apiKeys.findIndex(k => k.key === req.params.key);
      
      if (keyIndex === -1) {
        return res.status(404).json({
          success: false,
          message: 'API key not found'
        });
      }

      config.auth.apiKeys.splice(keyIndex, 1);
      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.json({
          success: true,
          message: 'API key deleted successfully'
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to delete API key'
        });
      }
    });

    router.post('/apikeys/:key/revoke', (req, res) => {
      const config = this.configManager.getConfig();
      config.auth = config.auth || {};
      config.auth.apiKeys = config.auth.apiKeys || [];
      
      const keyIndex = config.auth.apiKeys.findIndex(k => k.key === req.params.key);
      
      if (keyIndex === -1) {
        return res.status(404).json({
          success: false,
          message: 'API key not found'
        });
      }

      config.auth.apiKeys[keyIndex].enabled = false;
      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.json({
          success: true,
          message: 'API key revoked successfully'
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to revoke API key'
        });
      }
    });

    router.post('/apikeys/:key/enable', (req, res) => {
      const config = this.configManager.getConfig();
      config.auth = config.auth || {};
      config.auth.apiKeys = config.auth.apiKeys || [];
      
      const keyIndex = config.auth.apiKeys.findIndex(k => k.key === req.params.key);
      
      if (keyIndex === -1) {
        return res.status(404).json({
          success: false,
          message: 'API key not found'
        });
      }

      config.auth.apiKeys[keyIndex].enabled = true;
      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.json({
          success: true,
          message: 'API key enabled successfully'
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to enable API key'
        });
      }
    });

    router.get('/ratelimit', (req, res) => {
      const rlConfig = this.configManager.getRateLimitConfig();
      res.json({
        success: true,
        data: rlConfig
      });
    });

    router.put('/ratelimit', (req, res) => {
      const config = this.configManager.getConfig();
      config.rateLimit = {
        ...config.rateLimit,
        ...req.body
      };

      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.json({
          success: true,
          message: 'Rate limit config updated successfully',
          data: config.rateLimit
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to update rate limit config'
        });
      }
    });

    router.get('/cache', (req, res) => {
      const cacheConfig = this.configManager.getCacheConfig();
      const stats = this.gateways.cache ? this.gateways.cache.getStats() : { size: 0 };
      res.json({
        success: true,
        data: {
          config: cacheConfig,
          stats
        }
      });
    });

    router.put('/cache', (req, res) => {
      const config = this.configManager.getConfig();
      config.cache = {
        ...config.cache,
        ...req.body
      };

      const success = this.configManager.updateConfig(config);
      
      if (success) {
        res.json({
          success: true,
          message: 'Cache config updated successfully',
          data: config.cache
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to update cache config'
        });
      }
    });

    router.post('/cache/clear', (req, res) => {
      if (this.gateways.cache) {
        const cleared = this.gateways.cache.clearAll();
        res.json({
          success: true,
          message: `Cleared ${cleared} cache entries`
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Cache not available'
        });
      }
    });

    router.post('/cache/invalidate', (req, res) => {
      const { path } = req.body;
      if (this.gateways.cache && path) {
        const cleared = this.gateways.cache.invalidatePath(path);
        res.json({
          success: true,
          message: `Invalidated ${cleared} cache entries for path ${path}`
        });
      } else {
        res.status(400).json({
          success: false,
          message: 'Path is required'
        });
      }
    });

    router.get('/status', (req, res) => {
      const config = this.configManager.getConfig();
      res.json({
        success: true,
        data: {
          status: 'running',
          routes: (config.routes || []).length,
          apiKeys: ((config.auth || {}).apiKeys || []).length,
          authEnabled: (config.auth || {}).enabled !== false,
          rateLimitEnabled: (config.rateLimit || {}).enabled !== false,
          cacheEnabled: (config.cache || {}).enabled !== false,
          gatewayPort: (config.gateway || {}).port || 3000,
          adminPort: this.port
        }
      });
    });

    this.app.use('/api/admin', router);
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = this.app.listen(this.port, () => {
        console.log(`[Admin] Admin server running on http://localhost:${this.port}`);
        console.log(`[Admin] Admin API: http://localhost:${this.port}/api/admin`);
        console.log(`[Admin] Admin UI: http://localhost:${this.port}/`);
        resolve();
      });
      
      this.server.on('error', reject);
    });
  }

  stop() {
    if (this.server) {
      this.server.close();
    }
  }
}

module.exports = AdminServer;
