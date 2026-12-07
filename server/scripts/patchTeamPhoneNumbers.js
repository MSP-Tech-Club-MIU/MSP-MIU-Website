/**
 * Add optional phone number snapshots to team membership and invitation rows.
 * Safe to re-run; existing rows remain NULL and existing flows remain valid.
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const sequelize = require('../config/db');
const { ensureTeamPhoneSchema } = require('../utils/teamPhoneSchema');

(async () => {
  try {
    await sequelize.authenticate();

    await ensureTeamPhoneSchema(sequelize, console);
    console.log('Done.');
    process.exit(0);
  } catch (err) {
    console.error('patchTeamPhoneNumbers failed:', err);
    process.exit(1);
  }
})();
