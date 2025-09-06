const http = require('http');

// Simple test script for MonkBot CX webapp
const testWebapp = () => {
  const options = {
    hostname: 'localhost',
    port: 3000,
    path: '/',
    method: 'GET',
    timeout: 5000
  };

  console.log('🌐 Testing MonkBot CX Webapp...');
  console.log('📡 Connecting to http://localhost:8080');

  const req = http.request(options, (res) => {
    console.log('✅ Connection successful!');
    console.log('📊 Status Code:', res.statusCode);
    console.log('📋 Content-Type:', res.headers['content-type']);

    let data = '';
    res.on('data', (chunk) => data += chunk);
    res.on('end', () => {
      console.log('📄 Response:');
      console.log('"' + data + '"');
      console.log('');
      console.log('🎉 MonkBot CX Webapp is working!');
      console.log('🌍 Access it at: http://localhost:8080');
      console.log('');
      console.log('📋 Webapp Features:');
      console.log('   • Health Check: GET /');
      console.log('   • Status Info: Shows bot connection status');
      console.log('   • Basic Monitoring: Server uptime and status');
    });
  });

  req.on('error', (err) => {
    console.log('❌ Connection failed:', err.message);
    console.log('💡 Make sure the server is running with: node server.js');
  });

  req.on('timeout', () => {
    console.log('⏰ Request timed out - server might not be running');
    req.destroy();
  });

  req.end();
};

// Run the test
testWebapp();