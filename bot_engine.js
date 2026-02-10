// bot_engine.js - The core engine. Immutable after first build.
// Handles WebSocket, plugin sandboxing, error isolation, and state management.

const WebSocket = require('ws');
const { EventEmitter } = require('events');

class BotEngine extends EventEmitter {
  constructor(db) {
    super();
    this.ws = null;
    this.db = db;
    this.botState = 'stopped';
    this.roomStates = new Map(); // room_id -> { name, users: [] }
    this.pluginStates = new Map(); // plugin_name -> { status, error }
    this.masterAdmin = process.env.MASTER_ADMIN_USERNAME;
    this.activePlugins = [];
    this.locks = new Map(); // For resource locking
  }

  // --- Connection Management ---
  connect(token) {
    if (this.ws) {
      console.warn('[Engine] Connection attempt while another exists.');
      return;
    }
    const wsUrl = `wss://app.howdies.app/howdies?token=${token}`;
    this.ws = new WebSocket(wsUrl);
    this.botState = 'connecting';
    this.emit('stateChange', { botState: this.botState });

    this.ws.on('open', () => {
      this.botState = 'connected';
      console.log('[Engine] WebSocket connection established.');
      this.emit('log', 'Engine', 'INFO', 'WebSocket Connected');
      this.emit('stateChange', { botState: this.botState });
      // Start a ping interval to keep the connection alive
      this.pingInterval = setInterval(() => this.ws.ping(), 20000);
    });

    this.ws.on('message', (message) => {
      this.dispatch(message);
    });

    this.ws.on('error', (error) => {
      console.error('[Engine] WebSocket Error:', error.message);
      this.emit('log', 'Engine', 'ERROR', `WebSocket Error: ${error.message}`);
    });

    this.ws.on('close', () => {
      this.botState = 'stopped';
      clearInterval(this.pingInterval);
      this.ws = null;
      console.log('[Engine] WebSocket connection closed.');
      this.emit('log', 'Engine', 'INFO', 'WebSocket Disconnected');
      this.emit('stateChange', { botState: this.botState });
    });
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
    }
  }

  // --- Event Dispatcher ---
  dispatch(message) {
    try {
      const data = JSON.parse(message);
      this.emit('log', 'WebSocket', 'EVENT_IN', `Handler: ${data.handler || 'N/A'}`, data);
      
      // Emit a generic event for plugins to listen to
      // e.g., 'event:chatroommessage', 'event:userjoin'
      if (data.handler) {
        this.emit(`event:${data.handler}`, data);
      }

    } catch (error) {
      console.error('[Engine] Failed to parse incoming message:', message);
      this.emit('log', 'Engine', 'ERROR', 'Failed to parse JSON message', message);
    }
  }

  // --- Plugin Interface ---

  registerPlugins(plugins) {
    this.activePlugins = plugins;
    plugins.forEach(p => {
        try {
            p.load(this); // Pass the engine instance to the plugin
            this.pluginStates.set(p.name, { status: 'Loaded' });
            this.emit('log', 'Engine', 'INFO', `Plugin '${p.name}' loaded successfully.`);
        } catch (error) {
            this.pluginStates.set(p.name, { status: 'Error', error: error.message });
            this.emit('log', 'Engine', 'ERROR', `Failed to load plugin '${p.name}': ${error.message}`);
        }
    });
    this.emit('stateChange', { pluginStates: this.getPluginStates() });
  }

  /**
   * Safe wrapper for plugins to send data.
   * @param {object} payload - The JSON payload to send.
   */
  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        const payloadStr = JSON.stringify(payload);
        this.ws.send(payloadStr);
        this.emit('log', 'WebSocket', 'EVENT_OUT', `Handler: ${payload.handler}`, payload);
      } catch (error) {
        this.emit('log', 'Engine', 'ERROR', `Failed to send payload: ${error.message}`, payload);
      }
    }
  }

  /**
   * Provides access to the database for plugins.
   * @returns The database instance.
   */
  getDb() {
    return this.db;
  }
  
  /**
   * Provides master admin info to plugins.
   * @returns {string} The master admin's username.
   */
  getMasterAdmin() {
    return this.masterAdmin;
  }
  
  // --- Thread Safety Helpers ---

  /**
   * Acquires a lock on a resource.
   * @param {string} resourceId - A unique ID for the resource (e.g., 'game_123').
   * @returns {Promise<boolean>} True if lock is acquired, false otherwise.
   */
  async lock(resourceId) {
    if (this.locks.has(resourceId)) {
      return false; // Already locked
    }
    this.locks.set(resourceId, true);
    return true;
  }

  /**
   * Releases a lock on a resource.
   * @param {string} resourceId - The unique ID for the resource.
   */
  unlock(resourceId) {
    this.locks.delete(resourceId);
  }

  // --- State Reporting ---
  getFullState() {
    return {
      botState: this.botState,
      roomStates: Object.fromEntries(this.roomStates),
      pluginStates: this.getPluginStates()
    };
  }
  
  getPluginStates() {
    return Object.fromEntries(this.pluginStates);
  }
}

module.exports = BotEngine;
