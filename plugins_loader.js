// plugins_loader.js - Loads, registers, and isolates plugins.

const fs = require('fs');
const path = require('path');

const PLUGINS_DIR = path.join(__dirname, 'plugins');

function loadPlugins() {  
  const loadedPlugins = [];
  
  if (!fs.existsSync(PLUGINS_DIR)) {
      console.warn(`[Loader] Plugins directory not found at ${PLUGINS_DIR}. Creating it.`);
      fs.mkdirSync(PLUGINS_DIR);
      return [];
  }

  const pluginFiles = fs.readdirSync(PLUGINS_DIR).filter(file => file.endsWith('.js'));

  for (const file of pluginFiles) {
    try {
      const pluginPath = path.join(PLUGINS_DIR, file);
      const plugin = require(pluginPath);

      // Validate the plugin structure
      if (typeof plugin.name !== 'string' || typeof plugin.load !== 'function') {
        throw new Error("Plugin must export 'name' (string) and 'load' (function).");
      }
      
      loadedPlugins.push(plugin);
      console.log(`[Loader] Discovered plugin: ${plugin.name}`);

    } catch (error) {
      console.error(`[Loader] Failed to load plugin from ${file}:`, error.message);
      // We continue loading other plugins even if one fails.
    }
  }
  
  return loadedPlugins;
}

module.exports = {
  loadPlugins
};
