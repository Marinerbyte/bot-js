// plugins/example_plugin.js - An example of a feature plugin.

const plugin = {
  name: "ExamplePlugin",
  
  /**
   * Called by the plugin loader.
   * @param {BotEngine} engine - The core bot engine instance.
   */
  load: function(engine) {
    console.log(`[${this.name}] Plugin loaded. Accessing engine...`);

    // Listen for a specific event from the engine
    engine.on('event:chatroommessage', (data) => this.handleMessage(engine, data));
    engine.on('event:userjoin', (data) => this.handleUserJoin(engine, data));
  },

  /**
   * Handles incoming chat room messages.
   * @param {BotEngine} engine
   * @param {object} data - The message payload from the server.
   */
  handleMessage: function(engine, data) {
    const text = data.text || "";
    const username = data.username || "Unknown";
    
    // Simple command example
    if (text.toLowerCase() === "!ping") {
        // Use the engine's safe send method
        engine.send({
            handler: "chatroommessage",
            roomid: data.roomid,
            type: "text",
            text: "Pong!"
        });
    }

    // Example of an admin-only command
    if (text.toLowerCase() === "!status" && username === engine.getMasterAdmin()) {
        const status = engine.getFullState();
        engine.send({
            handler: "chatroommessage",
            roomid: data.roomid,
            type: "text",
            text: `Bot is ${status.botState}. Plugins loaded: ${Object.keys(status.pluginStates).length}`
        });
    }
  },

  /**
   * Handles a user joining the room.
   * @param {BotEngine} engine
   * @param {object} data - The userjoin payload.
   */
  handleUserJoin: function(engine, data) {
    const username = data.username || "Someone";
    console.log(`[${this.name}] User joined: ${username}`);
    
    // This could be extended with a welcome message feature.
  }
};

module.exports = plugin;
