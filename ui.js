// ui.js - SINGLE FILE UI. Contains all HTML, CSS, and client-side JS.

const http = require('http');
const { Server } = require("socket.io");

function startUi(app, engine, loginCallback, logoutCallback) {
  const server = http.createServer(app);
  const io = new Server(server);
  const PROMPT_TEXT = `--- PROMPT TEXT GOES HERE ---`; // Replace with the full prompt

  // Serve the main HTML page
  app.get('/', (req, res) => {
    res.send(getHtmlContent(PROMPT_TEXT));
  });

  // Real-time communication with the frontend
  io.on('connection', (socket) => {
    console.log('[UI] A user connected to the control panel.');
    
    // Send initial full state to the new client
    socket.emit('stateUpdate', engine.getFullState());

    // Handle actions from the UI
    socket.on('startBot', (data) => loginCallback(data));
    socket.on('stopBot', () => logoutCallback());
    
    socket.on('disconnect', () => {
      console.log('[UI] A user disconnected.');
    });
  });
  
  // Forward engine logs and state changes to all UI clients
  engine.on('log', (source, type, summary, payload) => {
    io.emit('log', { timestamp: new Date(), source, type, summary, payload });
  });

  engine.on('stateChange', (state) => {
    io.emit('stateUpdate', state);
  });

  return server;
}

function getHtmlContent(prompt) {
  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Bot Control Panel</title>
      <script src="/socket.io/socket.io.js"></script>
      <style>
        /* CSS for the entire UI */
        body { font-family: 'Segoe UI', sans-serif; background-color: #121212; color: #e0e0e0; margin: 0; display: flex; flex-direction: column; height: 100vh; }
        .container { display: flex; flex: 1; overflow: hidden; }
        .sidebar { background-color: #1e1e1e; padding: 20px; width: 300px; display: flex; flex-direction: column; border-right: 1px solid #333; }
        .main-content { flex: 1; padding: 20px; display: flex; flex-direction: column; overflow: hidden; }
        h1, h2 { color: #4CAF50; border-bottom: 2px solid #4CAF50; padding-bottom: 5px; }
        .panel { background-color: #2a2a2a; border-radius: 8px; padding: 15px; margin-bottom: 20px; }
        
        /* Button Styles */
        button { background-color: #4CAF50; color: white; border: none; padding: 12px 20px; border-radius: 25px; cursor: pointer; font-size: 16px; transition: all 0.3s ease; }
        button:hover { background-color: #45a049; box-shadow: 0 4px 15px rgba(76, 175, 80, 0.4); }
        .stop-button { background-color: #f44336; }
        .stop-button:hover { background-color: #e53935; box-shadow: 0 4px 15px rgba(244, 67, 54, 0.4); }

        /* 3D Button Effect */
        .btn-3d {
            position: relative; border: 0; padding: 15px 25px;
            background-color: #4CAF50; color: #fff;
            border-radius: 5px; box-shadow: inset 0 -2px 0 0 rgba(0,0,0,.2), 0 2px 2px 0 rgba(0,0,0,.2);
            transition: all .1s ease-out;
        }
        .btn-3d:active { top: 2px; box-shadow: inset 0 0 0 0 #000, 0 0 0 0 #000; }
        .btn-3d.stop-button { background-color: #f44336; }

        /* Input Styles */
        input { width: calc(100% - 20px); padding: 10px; margin-bottom: 10px; background-color: #333; border: 1px solid #555; color: #e0e0e0; border-radius: 4px; }
        
        /* Log View Styles */
        #log-view { flex: 1; background-color: #000; border-radius: 8px; padding: 10px; overflow-y: auto; font-family: 'Courier New', monospace; font-size: 14px; }
        .log-entry { margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid #222; cursor: pointer; }
        .log-summary { display: flex; align-items: center; }
        .log-ts { color: #888; margin-right: 10px; }
        .log-src { color: #00bcd4; margin-right: 10px; font-weight: bold; }
        .log-type-INFO { color: #fff; }
        .log-type-EVENT_IN { color: #8bc34a; }
        .log-type-EVENT_OUT { color: #ff9800; }
        .log-type-ERROR { color: #f44336; font-weight: bold; }
        .log-payload { background-color: #1a1a1a; padding: 10px; margin-top: 5px; border-radius: 4px; display: none; white-space: pre-wrap; word-break: break-all; }
        
        /* Plugin Status */
        #plugin-list { list-style: none; padding: 0; }
        #plugin-list li { background-color: #333; padding: 8px 12px; margin-bottom: 5px; border-radius: 4px; display: flex; justify-content: space-between; }
        .status-Loaded { color: #8bc34a; }
        .status-Active { color: #4CAF50; }
        .status-Error { color: #f44336; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="sidebar">
          <h2>Controls</h2>
          <div class="panel">
            <button id="toggle-bot-btn" class="btn-3d">Start Bot</button>
            <p>Status: <b id="bot-status">Stopped</b></p>
          </div>
          <div class="panel" id="login-panel">
            <input type="text" id="bot-id" placeholder="Bot ID (from .env)">
            <input type="password" id="bot-password" placeholder="Bot Password (from .env)">
          </div>
          <div class="panel">
            <button id="copy-prompt-btn">Copy Full Prompt</button>
          </div>
          
          <h2>Plugins</h2>
          <div class="panel">
            <ul id="plugin-list"></ul>
          </div>
        </div>

        <div class="main-content">
          <h1>Live Logs</h1>
          <div id="log-view"></div>
        </div>
      </div>

      <script>
        const socket = io();
        const toggleBotBtn = document.getElementById('toggle-bot-btn');
        const botStatusEl = document.getElementById('bot-status');
        const loginPanel = document.getElementById('login-panel');
        const botIdInput = document.getElementById('bot-id');
        const botPasswordInput = document.getElementById('bot-password');
        const copyPromptBtn = document.getElementById('copy-prompt-btn');
        const logView = document.getElementById('log-view');
        const pluginList = document.getElementById('plugin-list');

        let isBotRunning = false;
        const promptToCopy = \`${prompt.replace(/\\/g, '\\\\').replace(/`/g, '\\`')}\`;

        // --- Event Listeners ---
        toggleBotBtn.addEventListener('click', () => {
          if (isBotRunning) {
            socket.emit('stopBot');
          } else {
            socket.emit('startBot', {
              bot_id: botIdInput.value,
              bot_password: botPasswordInput.value
            });
          }
        });

        copyPromptBtn.addEventListener('click', () => {
          navigator.clipboard.writeText(promptToCopy).then(() => {
            alert('Prompt copied to clipboard!');
          }, () => {
            alert('Failed to copy prompt.');
          });
        });

        logView.addEventListener('click', (e) => {
            const entry = e.target.closest('.log-entry');
            if (entry) {
                const payloadEl = entry.querySelector('.log-payload');
                if (payloadEl) {
                    payloadEl.style.display = payloadEl.style.display === 'none' ? 'block' : 'none';
                }
            }
        });


        // --- Socket.IO Handlers ---
        socket.on('stateUpdate', (state) => {
          if (state.botState) {
            updateBotStatus(state.botState);
          }
          if (state.pluginStates) {
            updatePluginList(state.pluginStates);
          }
        });

        socket.on('log', (log) => {
          addLogEntry(log);
        });

        // --- UI Update Functions ---
        function updateBotStatus(status) {
          botStatusEl.textContent = status.charAt(0).toUpperCase() + status.slice(1);
          isBotRunning = (status === 'connected' || status === 'connecting');
          
          toggleBotBtn.textContent = isBotRunning ? 'Stop Bot' : 'Start Bot';
          toggleBotBtn.classList.toggle('stop-button', isBotRunning);
          loginPanel.style.display = isBotRunning ? 'none' : 'block';
        }

        function updatePluginList(plugins) {
            pluginList.innerHTML = '';
            for (const name in plugins) {
                const state = plugins[name];
                const li = document.createElement('li');
                li.innerHTML = \`
                    <span>\${name}</span>
                    <span class="status-\${state.status}">\${state.status}</span>
                \`;
                pluginList.appendChild(li);
            }
        }
        
        function addLogEntry({ timestamp, source, type, summary, payload }) {
            const entry = document.createElement('div');
            entry.className = 'log-entry';
            
            const ts = new Date(timestamp).toLocaleTimeString();
            const payloadHtml = payload ? \`<pre class="log-payload">\${JSON.stringify(payload, null, 2)}</pre>\` : '';

            entry.innerHTML = \`
                <div class="log-summary">
                    <span class="log-ts">[\${ts}]</span>
                    <span class="log-src">[\${source}]</span>
                    <span class="log-type-\${type}">\${type}:</span>
                    <span style="margin-left: 5px;">\${summary}</span>
                </div>
                \${payloadHtml}
            \`;
            logView.appendChild(entry);
            logView.scrollTop = logView.scrollHeight;
        }

      </script>
    </body>
    </html>
  `;
}

module.exports = { startUi };
