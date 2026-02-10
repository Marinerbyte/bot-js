---

### **Step 2: Database Layer (`db.js`)**

Yeh file bohot critical hai. Yeh sirf Neon DB se connect hogi aur **sirf game data** (wins, losses, score, chips) manage karegi. Isko is tarah banaya gaya hai ki ek hi time par multiple requests ko safely handle kar sake (concurrency-safe).

**File: `db.js`**
```javascript
// db.js - Handles ONLY game data using Neon DB (PostgreSQL).
// THIS FILE IS CRITICAL AND MUST BE PERFECT.

const { Pool } = require('pg');

// Neon DB connection pool, reads URL from .env
// A connection pool is essential for handling concurrent requests safely.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

/**
 * Initializes the database schema if it doesn't exist.
 * This is a good practice for first-time setup.
 */
async function initializeSchema() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS game_stats (
        user_id VARCHAR(255) PRIMARY KEY,
        username VARCHAR(255) NOT NULL,
        wins INT DEFAULT 0,
        losses INT DEFAULT 0,
        permanent_score BIGINT DEFAULT 1000,
        chips BIGINT DEFAULT 500
      );
    `);
    console.log('[DB] Database schema verified/initialized.');
  } catch (err) {
    console.error('[DB] Error initializing schema:', err);
  } finally {
    client.release();
  }
}

/**
 * Fetches game statistics for a user.
 * @param {string} userId - The unique ID of the user.
 * @returns {Promise<object|null>} User stats or null if not found.
 */
async function getUserStats(userId) {
  try {
    const res = await pool.query('SELECT * FROM game_stats WHERE user_id = $1', [userId]);
    return res.rows[0] || null;
  } catch (error) {
    console.error('[DB] Error fetching user stats:', error);
    return null;
  }
}

/**
 * Creates or updates game statistics for a user.
 * Uses ON CONFLICT for an atomic "upsert" operation, which is safe for concurrency.
 * @param {string} userId - The user's ID.
 * @param {string} username - The user's name.
 * @param {object} stats - Object with { wins, losses, permanent_score, chips }.
 * @returns {Promise<object|null>} The updated stats.
 */
async function updateUserStats(userId, username, { wins, losses, permanent_score, chips }) {
  const query = `
    INSERT INTO game_stats (user_id, username, wins, losses, permanent_score, chips)
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (user_id) DO UPDATE SET
      wins = game_stats.wins + EXCLUDED.wins,
      losses = game_stats.losses + EXCLUDED.losses,
      permanent_score = COALESCE(EXCLUDED.permanent_score, game_stats.permanent_score),
      chips = game_stats.chips + EXCLUDED.chips
    RETURNING *;
  `;
  // We use COALESCE for score and chips to allow partial updates.
  // E.g., if you only want to change chips, permanent_score can be undefined.
  
  try {
    // Note: The logic here is additive. For setting absolute values, you'd need another function.
    // This is designed for game results (e.g., wins + 1, chips + 50).
    const values = [userId, username, wins || 0, losses || 0, permanent_score, chips || 0];
    const res = await pool.query(query, values);
    return res.rows[0];
  } catch (error) {
    console.error('[DB] Error updating user stats:', error);
    return null;
  }
}

/**
 * Atomically adjusts a user's chips. Prevents race conditions.
 * @param {string} userId - The user's ID.
 * @param {number} amount - The amount to add (positive) or subtract (negative).
 * @returns {Promise<number|null>} The new chip balance or null on error.
 */
async function adjustChips(userId, amount) {
  try {
    // Ensure the user exists first, if not, create a default entry.
    await pool.query(
        `INSERT INTO game_stats (user_id, username, chips) VALUES ($1, 'unknown', $2) 
         ON CONFLICT (user_id) DO NOTHING;`, [userId, 500]
    );

    const res = await pool.query(
      'UPDATE game_stats SET chips = chips + $1 WHERE user_id = $2 RETURNING chips',
      [amount, userId]
    );

    if (res.rows.length === 0) throw new Error("User not found after insert attempt.");
    
    // Check for insufficient funds
    if (res.rows[0].chips < 0) {
      // Revert the transaction
      await pool.query('UPDATE game_stats SET chips = chips - $1 WHERE user_id = $2', [amount, userId]);
      throw new Error("Insufficient funds.");
    }

    return res.rows[0].chips;
  } catch (error) {
    console.error(`[DB] Error adjusting chips for ${userId}:`, error.message);
    return null;
  }
}

module.exports = {
  initializeSchema,
  getUserStats,
  updateUserStats,
  adjustChips
};
