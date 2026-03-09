const http = require('http');
const { SocksProxyAgent } = require('socks-proxy-agent');

const proxy = 'socks5://127.0.0.1:1080';
const agent = new SocksProxyAgent(proxy);

const urls = [
  'http://example.com/',
  'http://example.org/',
  'http://example.net/'
];

console.log('Sending 3 concurrent requests through the SOCKS5 tunnel...');

Promise.all(urls.map((url, i) => {
  return new Promise((resolve, reject) => {
    http.get(url, { agent }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        console.log(`✅ Request ${i+1} (${url}) finished with status: ${res.statusCode} | Length: ${data.length} bytes`);
        resolve();
      });
    }).on('error', (err) => {
      console.error(`❌ Request ${i+1} failed:`, err.message);
      reject(err);
    });
  });
})).then(() => {
  console.log('🎉 All concurrent multiplexed requests succeeded!');
});
