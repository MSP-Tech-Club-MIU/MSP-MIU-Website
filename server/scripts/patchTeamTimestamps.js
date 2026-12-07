/**
 * Ensure team-related timestamp columns have a DB-side default.
 *
 * Raw INSERTs in server/controllers/teams.js omit created_at / joined_at /
 * invited_at and rely on MySQL's DEFAULT CURRENT_TIMESTAMP. Older databases
 * were created before those defaults existed, so MySQL strict mode rejects
 * the inserts with "Field 'created_at' doesn't have a default value".
 *
 * Safe to re-run.
 */
require('dotenv').config();
const sequelize = require('../config/db');

const COLUMNS = [
  { table: 'teams', column: 'created_at' },
  { table: 'team_members', column: 'joined_at' },
  { table: 'team_invitations', column: 'invited_at' }
];

async function tableExists(table) {
  const [rows] = await sequelize.query(
    `SELECT TABLE_NAME
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?`,
    { replacements: [table] }
  );
  return rows.length > 0;
}

async function getColumnMeta(table, column) {
  const [rows] = await sequelize.query(
    `SELECT COLUMN_DEFAULT, IS_NULLABLE, DATA_TYPE
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    { replacements: [table, column] }
  );
  return rows[0] || null;
}

(async () => {
  try {
    await sequelize.authenticate();

    for (const { table, column } of COLUMNS) {
      if (!(await tableExists(table))) {
        console.log(`Table ${table} not found - skipping ${table}.${column}`);
        continue;
      }

      const meta = await getColumnMeta(table, column);
      if (!meta) {
        console.log(`Column ${table}.${column} not found - skipping`);
        continue;
      }

      const defaultValue = meta.COLUMN_DEFAULT == null ? '' : String(meta.COLUMN_DEFAULT).toUpperCase();
      if (defaultValue.includes('CURRENT_TIMESTAMP')) {
        console.log(`${table}.${column} already has DEFAULT CURRENT_TIMESTAMP - skipped`);
        continue;
      }

      await sequelize.query(
        `ALTER TABLE \`${table}\` MODIFY COLUMN \`${column}\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP`
      );
      console.log(`Fixed ${table}.${column} -> DEFAULT CURRENT_TIMESTAMP`);
    }

    console.log('Done.');
    process.exit(0);
  } catch (err) {
    console.error('patchTeamTimestamps failed:', err);
    process.exit(1);
  }
})();
