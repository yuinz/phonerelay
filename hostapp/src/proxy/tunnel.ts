import 'react-native-get-random-values';
import { RELAY_URL } from '../config';
import TcpSocket from 'react-native-tcp-socket';
import { Buffer } from 'buffer';

let ws: WebSocket | null = null;
let socks5Server: any = null;

// Track active multiplexed connections
const activeSockets = new Map<string, any>();

export async function startProxy(): Promise<string> {
  try {
    const res = await fetch(`${RELAY_URL}/session`, { method: 'POST' });
    const { code } = await res.json();

    // Start local pseudo-SOCKS5 server on port 1081 (to emulate the test-host environment)
    socks5Server = startLocalSocks5(1081);

    const wsUrl = RELAY_URL.replace('https', 'wss').replace('http', 'ws');
    ws = new WebSocket(`${wsUrl}/host/${code}`);
    // Optional: ws.binaryType = 'arraybuffer'; but RN typically gives string or Blob, we'll parse standard formats.

    ws.onmessage = (event) => {
      let messageBuffer: Buffer;
      if (typeof event.data === 'string') {
          // Fallback if data arrives as base64 or utf8, we try base64 first just in case
          // But Relay passes raw buffers which might show up as strings in standard RN.
          // In production we'd ensure binaryType ArrayBuffer.
          messageBuffer = Buffer.from(event.data as string, 'binary');
      } else {
          // If ArrayBuffer or Blob
          messageBuffer = Buffer.from(event.data as ArrayBuffer);
      }

      if (messageBuffer.length < 17) return;

      const idBytes = messageBuffer.subarray(0, 16);
      const connectionId = [...idBytes].map(b => b.toString(16).padStart(2, '0')).join('');
      const formattedId = `${connectionId.slice(0,8)}-${connectionId.slice(8,12)}-${connectionId.slice(12,16)}-${connectionId.slice(16,20)}-${connectionId.slice(20)}`;
      
      const command = messageBuffer.readUInt8(16);
      const payloadData = messageBuffer.subarray(17);

      let localSocket = activeSockets.get(formattedId);

      if (command === 0x01) {
        // [0x01] NEW CONNECTION
        if (!localSocket) {
             console.log(`[Host] Multiplex: Opening new pipe for ${formattedId}`);
             localSocket = TcpSocket.createConnection({ port: 1081, host: '127.0.0.1' }, () => {});
             activeSockets.set(formattedId, localSocket);
             
             localSocket.on('data', (data: any) => {
                if (ws?.readyState === WebSocket.OPEN) {
                    const dataBuffer = Buffer.from(data);
                    const packet = Buffer.alloc(17 + dataBuffer.length);
                    packet.set(idBytes, 0);
                    packet.writeUInt8(0x00, 16);
                    packet.set(dataBuffer, 17);
                    // RN WebSocket send accepts TypedArrays
                    ws.send(packet);
                }
             });

             localSocket.on('error', (err: any) => console.error(`[Host] Socket Error [${formattedId}]:`, err.message));
             
             localSocket.on('close', () => {
                 activeSockets.delete(formattedId);
                 if (ws?.readyState === WebSocket.OPEN) {
                    const disconnectPacket = Buffer.alloc(17);
                    disconnectPacket.set(idBytes, 0);
                    disconnectPacket.writeUInt8(0x02, 16);
                    ws.send(disconnectPacket);
                 }
             });
        }
      } else if (command === 0x00 && localSocket) {
         // [0x00] RAW DATA
         localSocket.write(payloadData);
      } else if (command === 0x02 && localSocket) {
         // [0x02] DISCONNECT
         localSocket.destroy();
         activeSockets.delete(formattedId);
      }
    };

    ws.onerror = (e: any) => console.error('[tunnel] ws error', e.message);

    return code;
  } catch (error) {
    console.error('Failed to start proxy tunnel', error);
    return 'ERROR';
  }
}

export function stopProxy() {
  ws?.close();
  socks5Server?.close();
  Array.from(activeSockets.values()).forEach(socket => socket.destroy());
  activeSockets.clear();
  ws = null;
  socks5Server = null;
}

function startLocalSocks5(port: number) {
  // Mock TCP Server just to swallow the multiplexed connections 
  // until a true React Native SOCKS5 parser is written.
  const server: any = TcpSocket.createServer((socket) => {
    socket.on('data', () => {
       // Currently blindly discards data or responds with static mock
       // To bridge to the internet, we need an RN SOCKS5 module.
    });
  }).listen({ port, host: '0.0.0.0' });

  return server;
}
