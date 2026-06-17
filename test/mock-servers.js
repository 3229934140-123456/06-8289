const http = require('http');

function createMockServer(port, serviceName) {
  const server = http.createServer((req, res) => {
    const data = {
      service: serviceName,
      method: req.method,
      path: req.url,
      headers: req.headers,
      timestamp: new Date().toISOString()
    };
    
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Service', serviceName);
    res.end(JSON.stringify(data, null, 2));
  });
  
  server.listen(port, () => {
    console.log(`[Mock] ${serviceName} running on http://localhost:${port}`);
  });
  
  return server;
}

const server1 = createMockServer(8081, 'user-service');
const server2 = createMockServer(8082, 'order-service');

process.on('SIGINT', () => {
  server1.close();
  server2.close();
  process.exit(0);
});
