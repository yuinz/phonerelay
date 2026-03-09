const { WebSocket } = require('ws');
const net = require('net');
const socks = require('socksv5');

const socksServer = socks.createServer((info, accept, deny) => {
  accept(); 
});
socksServer.useAuth(socks.auth.None());
socksServer.listen(1081, '127.0.0.1', () => {
  console.log('🟢 [Host] Internal SOCKS5 server listening on 1081');
  connectToRelay();
});

// Map to track active outgoing connections to the local SOCKS server
const activeSockets = new Map();

async function connectToRelay() {
  try {
    const RELAY_URL = 'https://phonerelay.onrender.com';
    console.log(`[Host] Requesting session code from ${RELAY_URL}/session...`);
    
    const res = await fetch(`${RELAY_URL}/session`, { method: 'POST' });
    const { code } = await res.json();
    console.log(`\n================================`);
    console.log(`🔑 HOST SESSION CODE: ${code}`);
    console.log(`================================\n`);

    const ws = new WebSocket(`wss://phonerelay.onrender.com/host/${code}`);

    ws.on('open', () => {
      console.log('🟢 [Host] Connected to Relay WebSocket. Waiting for client...');
    });

    ws.on('message', (message) => {
      if (message.length < 17) return;

      const idBytes = message.subarray(0, 16);
      const connectionId = [...idBytes].map(b => b.toString(16).padStart(2, '0')).join('');
      const formattedId = `${connectionId.slice(0,8)}-${connectionId.slice(8,12)}-${connectionId.slice(12,16)}-${connectionId.slice(16,20)}-${connectionId.slice(20)}`;
      
      const command = message.readUInt8(16);
      const payloadData = message.subarray(17);

      let localSocket = activeSockets.get(formattedId);

      if (command === 0x01) {
        // [0x01] NEW CONNECTION REQUEST command from client
        if (!localSocket) {
             console.log(`🔗 [Host] Opening new pipeline for ${formattedId}`);
             localSocket = net.connect(1081, '127.0.0.1');
             activeSockets.set(formattedId, localSocket);
             
             localSocket.on('data', (data) => {
                // If SOCKS outputs something, prefix with UUID and pipe back to Client
                if (ws.readyState === WebSocket.OPEN) {
                    const packet = Buffer.alloc(17 + data.length);
                    packet.set(idBytes, 0);
                    packet.writeUInt8(0x00, 16);
                    packet.set(data, 17);
                    ws.send(packet);
                }
             });

             localSocket.on('error', (err) => console.error(`[Host] Socket Error [${formattedId}]:`, err.message));
             
             localSocket.on('close', () => {
                 activeSockets.delete(formattedId);
                  // Announce connection finished back to client
                 if (ws.readyState === WebSocket.OPEN) {
                    const disconnectPacket = Buffer.alloc(17);
                    disconnectPacket.set(idBytes, 0);
                    disconnectPacket.writeUInt8(0x02, 16);
                    ws.send(disconnectPacket);
                 }
             });
        }
      } else if (command === 0x00 && localSocket && !localSocket.destroyed) {
         // [0x00] RAW DATA command from client
         localSocket.write(payloadData);
      } else if (command === 0x02 && localSocket) {
         // [0x02] DISCONNECT command from client
         localSocket.destroy();
         activeSockets.delete(formattedId);
      }
    });

    ws.on('close', () => {
        console.log('🔴 [Host] Disconnected from Relay');
        activeSockets.forEach(socket => socket.destroy());
        process.exit();
    });

  } catch (e) {
      console.error('Failed to start Host', e.message);
  }
}
