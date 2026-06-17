const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');

class ConfigManager extends EventEmitter {
  constructor(configPath) {
    super();
    this.configPath = configPath || path.join(__dirname, '../../config/gateway.json');
    this.config = null;
    this.watcher = null;
    this.loadConfig();
    this.watchConfig();
  }

  loadConfig() {
    try {
      const raw = fs.readFileSync(this.configPath, 'utf8');
      this.config = JSON.parse(raw);
      console.log('[Config] Configuration loaded successfully');
      return this.config;
    } catch (err) {
      console.error('[Config] Failed to load config:', err.message);
      throw err;
    }
  }

  watchConfig() {
    try {
      this.watcher = fs.watch(this.configPath, (eventType) => {
        if (eventType === 'change') {
          console.log('[Config] Configuration file changed, reloading...');
          try {
            const raw = fs.readFileSync(this.configPath, 'utf8');
            const newConfig = JSON.parse(raw);
            this.config = newConfig;
            this.emit('configChanged', this.config);
            console.log('[Config] Configuration reloaded successfully');
          } catch (err) {
            console.error('[Config] Failed to reload config:', err.message);
          }
        }
      });
      console.log('[Config] Watching for configuration changes');
    } catch (err) {
      console.error('[Config] Failed to watch config file:', err.message);
    }
  }

  getConfig() {
    return this.config;
  }

  updateConfig(newConfig) {
    try {
      this.config = newConfig;
      fs.writeFileSync(this.configPath, JSON.stringify(newConfig, null, 2), 'utf8');
      this.emit('configChanged', this.config);
      return true;
    } catch (err) {
      console.error('[Config] Failed to update config:', err.message);
      return false;
    }
  }

  getRoutes() {
    return this.config.routes || [];
  }

  getAuthConfig() {
    return this.config.auth || {};
  }

  getRateLimitConfig() {
    return this.config.rateLimit || {};
  }

  getCacheConfig() {
    return this.config.cache || {};
  }

  getGatewayConfig() {
    return this.config.gateway || {};
  }

  getLoggingConfig() {
    return this.config.logging || {};
  }

  close() {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }
}

module.exports = ConfigManager;
