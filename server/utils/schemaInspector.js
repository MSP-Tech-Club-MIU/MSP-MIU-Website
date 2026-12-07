const { QueryTypes } = require('sequelize');

async function hasColumn(sequelize, tableName, columnName) {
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

    return rows.length > 0;
  } catch {
    return false;
  }
}

module.exports = { hasColumn };
