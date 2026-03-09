# PhoneRelay — Project Outline

## Directory Structure
`phonerelay/`
  ├─ `server/`    (Node.js relay server)
  ├─ `host-app/`  (React Native APK for the friend in Oman)
  └─ `client/`    (Simple HTML/JS web client to test with)

## Phase 1: The Relay Server (Backend)
**Goal:** A dumb, fast Node.js WebSocket server that blindly passes data between Host and Client.
- [X] Set up Express + `ws` (WebSocket) in the `server` folder.
- [X] Endpoint to generate a 6-digit session code.
- [X] WebSocket listeners for `/host/:code` and `/client/:code`.
- [X] Traffic bridging logic (if host sends data, pass to client; if client sends, pass to host).
- *Action:* Server is running locally on `localhost:3000`.

## Phase 2: The Web Client (Frontend)
**Goal:** A stupid-simple HTML page to act as the "Nigeria" side of the connection.
- [X] A single `index.html` with an input field for the 6-digit code.
- [X] Connects to `/client/:code` via WebSocket.
- *Action:* Ready to test with the server.

## Phase 3: The Host App (React Native)
**Goal:** The Android app that acts as the "Oman" exit node.
- [X] Initialize a bare React Native project (`hostapp`).
- [X] Implement UI: One big ON/OFF toggle switch.
- Core logic:
  - [X] 1. Fetch session code from the server.
  - [X] 2. Start local SOCKS5 proxy on port `1080` (using `react-native-tcp-socket`).
  - [X] 3. Open WebSocket to `/host/:code`.
  - [X] 4. Pipe traffic between local SOCKS5 proxy and the WebSocket tunnel.

## Phase 4: Integration Test
- [X] Run Server locally.
- [X] Run Host App on Android Emulator (Simulated via `test-host/host.js`).
- [X] Open Web Client on your computer (Simulated via `client/client.js`).
- [X] Send a test payload through the Client -> Server -> Host App -> internet.

## Phase 5: Production Readiness (Next Steps)
Now that the core tunneling logic is proven, here is what is left to make it a real app:
1. **Connection Multiplexing (Important) ✅**
   - The Node.js reference architecture now correctly packs a 16-byte UUID on chunks to support parallel connections. 
   - *Next Step: Port this logic into the React Native `hostapp/src/proxy/tunnel.ts`. (We will need to configure `Buffer` support in React Native).*
2. **Setup Android Emulator / Build Actual APK**
   - Fix the local Android/Java SDK paths so we can compile `hostapp` into a `.apk` file for your friend to install.
3. **Deploy the Relay Server**
   - Push the `server` folder to Render.com so the relay is accessible over the public internet (instead of `localhost`).
