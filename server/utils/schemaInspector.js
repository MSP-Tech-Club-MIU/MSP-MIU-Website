const { QueryTypes } = require('sequelize');

const CACHE_TTL_MS = 30_000;
const columnCaches = new WeakMap();

async function hasColumn(sequelize, tableName, columnName) {
  let columnCache = columnCaches.get(sequelize);
  if (!columnCache) {
    columnCache = new Map();
    columnCaches.set(sequelize, columnCache);
  }

  const key = `${tableName}.${columnName}`;
  const cached = columnCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.exists;

  try {
    const rows = await sequelize.query(
      `SELECT 1
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND COLUMN_NAME = ?
       LIMIT 1`,
      {
        replacements: [tableName, columnName],
        type: QueryTypes.SELECT
      }
    );

    const exists = rows.length > 0;
    columnCache.set(key, { exists, expiresAt: Date.now() + CACHE_TTL_MS });
    return exists;
  } catch (error) {
    columnCache.delete(key);
    throw error;
  }
}

module.exports = { hasColumn };
