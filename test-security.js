const http = require('http');

// Test script to validate security improvements
console.log('🧪 Testing MonkBot CX Security Improvements...\n');

// Test 1: Health endpoint (should work without auth)
console.log('Test 1: Health endpoint (no auth required)');
const req1 = http.get('http://localhost:3000/health', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    console.log('✅ Status:', res.statusCode);
    console.log('✅ Response:', data);
    console.log('');
  });
}).on('error', (err) => {
  console.log('❌ Error:', err.message);
  console.log('');
});

// Test 2: Status endpoint without auth (should fail in production)
setTimeout(() => {
  console.log('Test 2: Status endpoint without auth (should fail)');
  const req2 = http.get('http://localhost:3000/status', (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      console.log('Status:', res.statusCode);
      if (res.statusCode === 401) {
        console.log('✅ Authentication correctly required');
      } else {
        console.log('⚠️  Response:', data);
      }
      console.log('');
    });
  }).on('error', (err) => {
    console.log('❌ Error:', err.message);
    console.log('');
  });
}, 1000);

// Test 3: Root endpoint
setTimeout(() => {
  console.log('Test 3: Root endpoint');
  const req3 = http.get('http://localhost:3000/', (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      console.log('✅ Status:', res.statusCode);
      console.log('✅ Response:', JSON.parse(data).message);
      console.log('');
    });
  }).on('error', (err) => {
    console.log('❌ Error:', err.message);
    console.log('');
  });
}, 2000);

setTimeout(() => {
  console.log('🎉 Security testing complete!');
  process.exit(0);
}, 3000);