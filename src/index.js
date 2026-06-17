const express = require('express');
const ConfigManager = require('./config/configManager');
const AuthMiddleware = require('./middleware/auth');
const RateLimitMiddleware = require('./middleware/rateLimit');
const LoggingMiddleware = require('./middleware/logging');
const CacheMiddleware = require('./middleware/cache');
const Router = require('./proxy/router');
const AdminServer = require('./admin/server');

class Gateway {
  constructor(configPath) {
    this.configManager = new ConfigManager(configPath);
    this.app = express();
    this.port = this.configManager.getGatewayConfig().port || 3000;
    
    this.setupMiddleware();
    this.setupRoutes();
  }

  setupMiddleware() {
    this.app.use(express.json());
    
    this.loggingMiddleware = new LoggingMiddleware(this.configManager);
    this.app.use(this.loggingMiddleware.middleware());
    
    this.authMiddleware = new AuthMiddleware(this.configManager);
    this.app.use(this.authMiddleware.middleware());
    
    this.rateLimitMiddleware = new RateLimitMiddleware(this.configManager);
    this.app.use(this.rateLimitMiddleware.middleware());
    
    this.cacheMiddleware = new CacheMiddleware(this.configManager);
  }

  setupRoutes() {
    this.router = new Router(this.configManager, this.cacheMiddleware);
    this.app.use(this.router.handler());
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = this.app.listen(this.port, () => {
        console.log(`[Gateway] API Gateway running on http://localhost:${this.port}`);
        resolve();
      });
      
      this.server.on('error', reject);
    });
  }

  stop() {
    if (this.server) {
      this.server.close();
    }
    this.configManager.close();
  }
}

async function main() {
  try {
    const configPath = process.env.GATEWAY_CONFIG;
    const gateway = new Gateway(configPath);
    const adminServer = new AdminServer(gateway.configManager, {
      cache: gateway.cacheMiddleware
    });

    await gateway.start();
    await adminServer.start();

    console.log('\n=== API Gateway Started ===');
    console.log(`Gateway Port: ${gateway.port}`);
    console.log(`Admin Port: ${adminServer.port}`);
    console.log(`Routes: ${gateway.configManager.getRoutes().length}`);
    console.log(`API Keys: ${(gateway.configManager.getAuthConfig().apiKeys || []).length}`);
    console.log('========================\n');

    const shutdown = () => {
      console.log('\n[Gateway] Shutting down...');
      gateway.stop();
      adminServer.stop();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('[Gateway] Failed to start:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { Gateway, main };
