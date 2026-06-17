class AuthMiddleware {
  constructor(configManager) {
    this.configManager = configManager;
    this.apiKeyMap = new Map();
    this.loadApiKeys();
    
    configManager.on('configChanged', () => {
      this.loadApiKeys();
    });
  }

  loadApiKeys() {
    const authConfig = this.configManager.getAuthConfig();
    this.enabled = authConfig.enabled !== false;
    this.headerName = (authConfig.headerName || 'X-API-Key').toLowerCase();
    
    this.apiKeyMap.clear();
    if (authConfig.apiKeys && Array.isArray(authConfig.apiKeys)) {
      for (const keyInfo of authConfig.apiKeys) {
        if (keyInfo.key) {
          this.apiKeyMap.set(keyInfo.key, {
            caller: keyInfo.caller || 'unknown',
            enabled: keyInfo.enabled !== false
          });
        }
      }
    }
    console.log(`[Auth] Loaded ${this.apiKeyMap.size} API keys (enabled: ${this.enabled})`);
  }

  middleware() {
    return (req, res, next) => {
      if (!this.enabled) {
        req.caller = 'anonymous';
        req.apiKey = null;
        return next();
      }

      const apiKey = req.headers[this.headerName];
      
      if (!apiKey) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'API key is required'
        });
      }

      const keyInfo = this.apiKeyMap.get(apiKey);
      
      if (!keyInfo) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid API key'
        });
      }

      if (!keyInfo.enabled) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'API key has been revoked'
        });
      }

      req.apiKey = apiKey;
      req.caller = keyInfo.caller;
      next();
    };
  }

  validateKey(apiKey) {
    if (!this.enabled) return { valid: true, caller: 'anonymous' };
    const keyInfo = this.apiKeyMap.get(apiKey);
    if (!keyInfo) return { valid: false, reason: 'invalid' };
    if (!keyInfo.enabled) return { valid: false, reason: 'revoked' };
    return { valid: true, caller: keyInfo.caller };
  }
}

module.exports = AuthMiddleware;
