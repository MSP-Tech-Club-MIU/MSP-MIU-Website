const { QueryTypes } = require('sequelize');

const PHONE_COLUMNS = [
  { table: 'team_members', column: 'phone_number' },
  { table: 'team_invitations', column: 'phone_number' }
];

async function columnExists(sequelize, table, column) {
  const rows = await sequelize.query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
     LIMIT 1`,
    {
      replacements: [table, column],
      type: QueryTypes.SELECT
    }
  );

  return rows.length > 0;
}

function isDuplicateColumnError(error) {
  const code = error?.original?.code || error?.parent?.code || error?.code;
  const errno = error?.original?.errno || error?.parent?.errno || error?.errno;
  return code === 'ER_DUP_FIELDNAME' || Number(errno) === 1060;
}

async function ensureTeamPhoneSchema(sequelize, logger = console) {
  for (const { table, column } of PHONE_COLUMNS) {
    if (await columnExists(sequelize, table, column)) {
      logger.info?.(`Schema ready: ${table}.${column}`);
      continue;
    }

    try {
      await sequelize.query(
        `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` VARCHAR(20) NULL`
      );
      logger.info?.(`Added nullable ${table}.${column}`);
    } catch (error) {
      // Concurrent app instances may race after both observe the column missing.
      if (!isDuplicateColumnError(error) || !(await columnExists(sequelize, table, column))) {
        throw error;
      }
      logger.info?.(`Schema ready: ${table}.${column} (added by another instance)`);
    }
  }
}

module.exports = { ensureTeamPhoneSchema };
