const express = require('express');
const { WebSocketServer } = require('ws');
const http = require('http');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const sessions = {}; // code → { host, client }

// Generate a random 6-digit session code
function makeCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

app.use(express.json());

// Simple health check so the public URL doesn't return "Cannot GET /"
app.get('/', (req, res) => {
  res.send('🌐 PhoneRelay Server is running!');
});

// Friend's app calls this to register a new session
app.post('/session', (req, res) => {
  const code = makeCode();
  sessions[code] = { host: null, client: null };
  console.log(`[session] created: ${code}`);
  res.json({ code });
});

// Check if a session code exists
app.get('/session/:code', (req, res) => {
  const exists = !!sessions[req.params.code];
  res.json({ exists });
});

wss.on('connection', (ws, req) => {
  const url = req.url;

  // Friend's phone connects here (Oman side)
  if (url.startsWith('/host/')) {
    const code = url.split('/host/')[1];
    if (!sessions[code]) return ws.close(4001, 'Invalid code');

    sessions[code].host = ws;
    console.log(`[host] connected: ${code}`);

    ws.on('message', (data) => {
      // Forward traffic from host → client blindly
      if (sessions[code]?.client?.readyState === 1) {
        sessions[code].client.send(data);
      }
    });

    ws.on('close', () => {
      console.log(`[host] disconnected: ${code}`);
      sessions[code]?.client?.close();
      delete sessions[code];
    });
  }

  // Your phone connects here (Nigeria side)
  else if (url.startsWith('/client/')) {
    const code = url.split('/client/')[1];
    if (!sessions[code]?.host) return ws.close(4002, 'Host not ready');

    sessions[code].client = ws;
    console.log(`[client] connected: ${code}`);

    ws.on('message', (data) => {
      // Forward traffic from client → host blindly
      if (sessions[code]?.host?.readyState === 1) {
        sessions[code].host.send(data);
      }
    });

    ws.on('close', () => {
      console.log(`[client] disconnected: ${code}`);
    });
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`PhoneRelay server running on port ${PORT}`));
