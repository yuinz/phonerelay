const { WebSocket } = require('ws');
const net = require('net');
const { v4: uuidv4, parse: uuidParse } = require('uuid');

const code = process.argv[2];
if (!code) {
  console.error("❌ Please provide a 6-digit session code.");
  console.log("Usage: node client.js 123456");
  process.exit(1);
}

const RELAY_URL = 'wss://phonerelay.onrender.com';
const ws = new WebSocket(`${RELAY_URL}/client/${code}`);

// Track all open TCP sockets from the local browser/curl
const activeSockets = new Map(); 

ws.on('open', () => {
  console.log(`🟢 Connected to Relay using session: ${code}`);

  const tcpServer = net.createServer((socket) => {
    // Generate a unique 16-byte UUID for this specific connection
    const connectionId = uuidv4();
    const idBytes = uuidParse(connectionId); // Uint8Array of 16 bytes
    
    activeSockets.set(connectionId, socket);
    console.log(`🔗 New stream started: ${connectionId}`);

    // Tell the Host that a NEW connection has been initiated
    // Control Packet: [16-byte UUID] + [1 byte command: 0x01 (Connect)]
    const connectPacket = Buffer.alloc(17);
    connectPacket.set(idBytes, 0);
    connectPacket.writeUInt8(0x01, 16);
    if (ws.readyState === WebSocket.OPEN) ws.send(connectPacket);

    // Any data the browser sends -> prefix with UUID and pipe to Relay
    socket.on('data', (data) => {
      // Data Packet: [16-byte UUID] + [1 byte command: 0x00 (Data)] + [Raw Data]
      const packet = Buffer.alloc(17 + data.length);
      packet.set(idBytes, 0);
      packet.writeUInt8(0x00, 16);
      packet.set(data, 17);

      if (ws.readyState === WebSocket.OPEN) ws.send(packet);
    });

    socket.on('error', (err) => console.error(`Socket Error [${connectionId}]:`, err.message));
    
    socket.on('close', () => {
      activeSockets.delete(connectionId);
      // Inform the Host this connection closed
      const disconnectPacket = Buffer.alloc(17);
      disconnectPacket.set(idBytes, 0);
      disconnectPacket.writeUInt8(0x02, 16); // 0x02 = Disconnect
      if (ws.readyState === WebSocket.OPEN) ws.send(disconnectPacket);
    });
  });

  tcpServer.listen(1080, '127.0.0.1', () => {
    console.log('🟢 SOCKS5 entry proxy listening locally on 127.0.0.1:1080');
  });
});

ws.on('message', (message) => {
  // All messages from the Relay will have the 16-byte connection UUID prefix + 1-byte command
  if (message.length < 17) return;

  const idBytes = message.subarray(0, 16);
  // Convert 16 bytes back to a UUID string to look up the socket
  const connectionId = [...idBytes].map(b => b.toString(16).padStart(2, '0')).join('');
  const formattedId = `${connectionId.slice(0,8)}-${connectionId.slice(8,12)}-${connectionId.slice(12,16)}-${connectionId.slice(16,20)}-${connectionId.slice(20)}`;
  
  const command = message.readUInt8(16);
  const data = message.subarray(17);

  const socket = activeSockets.get(formattedId);
  if (!socket || socket.destroyed) return;

  if (command === 0x00) {
    // Standard data payload -> write directly to the local browser socket
    socket.write(data);
  } else if (command === 0x02) {
    // The Host told us to close this pipe
    socket.destroy();
    activeSockets.delete(formattedId);
  }
});

ws.on('error', (err) => {
  console.error('🔴 WebSocket Error:', err.message);
});

ws.on('close', () => {
  console.log('⚫ Disconnected from Relay');
  if (tcpServer) {
    tcpServer.close();
  }
  process.exit(0);
});
