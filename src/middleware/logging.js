class LoggingMiddleware {
  constructor(configManager) {
    this.configManager = configManager;
    this.loadConfig();
    
    configManager.on('configChanged', () => {
      this.loadConfig();
    });
  }

  loadConfig() {
    const logConfig = this.configManager.getLoggingConfig();
    this.enabled = logConfig.enabled !== false;
    this.format = logConfig.format || 'combined';
    console.log(`[Logging] Enabled: ${this.enabled}, Format: ${this.format}`);
  }

  middleware() {
    return (req, res, next) => {
      if (!this.enabled) {
        return next();
      }

      const startTime = Date.now();
      const originalSend = res.send;
      let responseBody = null;

      res.send = function(body) {
        responseBody = body;
        return originalSend.call(this, body);
      };

      res.on('finish', () => {
        const duration = Date.now() - startTime;
        const logEntry = {
          timestamp: new Date().toISOString(),
          type: 'request',
          caller: req.caller || 'unknown',
          apiKey: req.apiKey ? '***' + req.apiKey.slice(-4) : null,
          method: req.method,
          path: req.path,
          originalUrl: req.originalUrl,
          statusCode: res.statusCode,
          durationMs: duration,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          fromCache: res.locals.fromCache || false,
          routeId: res.locals.routeId || null
        };

        if (this.format === 'json') {
          console.log(JSON.stringify(logEntry));
        } else {
          const statusColor = res.statusCode >= 500 ? 31 : res.statusCode >= 400 ? 33 : 32;
          console.log(
            `[${logEntry.timestamp}] \x1b[${statusColor}m${res.statusCode}\x1b[0m ` +
            `${req.method} ${req.originalUrl} - ${duration}ms ` +
            `- caller: ${logEntry.caller} ` +
            `${logEntry.fromCache ? '(cache)' : ''}`
          );
        }
      });

      next();
    };
  }
}

module.exports = LoggingMiddleware;
