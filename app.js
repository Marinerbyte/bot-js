// app.js - Main application entry point. Handles login/logout control.

// Load environment variables first
require('dotenv').config();

const express = require('express');
const axios = require('axios'); // For making login request
const BotEngine = require('./bot_engine');
const db = require('./db');
const pluginsLoader = require('./plugins_loader');
const ui = require('./ui');

const app = express();
const PORT = process.env.PORT || 3000;

// --- SINGLE SESSION STATE ---
let isBotActive = false;
let botToken = null;

// --- Initialize Core Components ---
// These are created once and reused.
const engine = new BotEngine(db);

// --- Login / Logout Logic ---

async function loginBot(credentials) {
  if (isBotActive) {
    console.warn('[App] Login denied: A bot session is already active.');
    engine.emit('log', 'App', 'WARNING', 'Login denied: Session already active.');
    return;
  }
  
  const { bot_id, bot_password } = credentials;
  if (!bot_id || !bot_password) {
    engine.emit('log', 'App', 'ERROR', 'Login failed: ID and Password are required.');
    return;
  }

  engine.emit('log', 'App', 'INFO', `Attempting login for bot: ${bot_id}`);

  try {
    const response = await axios.post("https://api.howdies.app/api/login", {
      username: bot_id,
      password: bot_password
    });
    
    botToken = response.data.token;
    if (!botToken) {
      throw new Error('No token received from API.');
    }
    
    isBotActive = true;
    engine.connect(botToken);
    engine.emit('log', 'App', 'INFO', 'Login successful. Token acquired.');

  } catch (error) {
    console.error('[App] Login failed:', error.message);
    engine.emit('log', 'App', 'ERROR', `Login failed: ${error.message}`);
    isBotActive = false;
  }
}

function logoutBot() {
  if (!isBotActive) {
    console.warn('[App] Logout ignored: No active session.');
    return;
  }
  engine.disconnect();
  isBotActive = false;
  botToken = null;
  engine.emit('log', 'App', 'INFO', 'Logout procedure initiated.');
}


// --- Main Application Start ---
async function main() {
  // 1. Initialize Database
  await db.initializeSchema();

  // 2. Load all plugins
  const plugins = pluginsLoader.loadPlugins();
  engine.registerPlugins(plugins);

  // 3. Start the UI, passing login/logout callbacks
  const server = ui.startUi(app, engine, loginBot, logoutBot);
  
  server.listen(PORT, () => {
    console.log(`[App] Control Panel UI is live at http://localhost:${PORT}`);
    engine.emit('log', 'App', 'INFO', `UI started on port ${PORT}`);
  });
}

main();
