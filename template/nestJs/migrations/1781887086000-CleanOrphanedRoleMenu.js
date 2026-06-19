const { MigrationInterface, QueryRunner } = require('typeorm');

class CleanOrphanedRoleMenu1781887086000 {
  name = 'CleanOrphanedRoleMenu1781887086000';

  async up(queryRunner) {
    await queryRunner.query(`
      DELETE rm FROM role_menu rm
      LEFT JOIN menu m ON rm.menu_id = m.id
      WHERE m.id IS NULL
    `);
  }

  async down(queryRunner) {
  }
}

module.exports = CleanOrphanedRoleMenu1781887086000;
