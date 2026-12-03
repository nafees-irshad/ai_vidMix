import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateVoices1796137598076 implements MigrationInterface {
  name = 'CreateVoices1796137598076';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`voices\` (
        \`id\` varchar(36) NOT NULL,
        \`user_id\` int NOT NULL,
        \`name\` varchar(100) NOT NULL,
        \`accent\` varchar(8) NOT NULL,
        \`sample_file\` varchar(255) NOT NULL,
        \`transcript\` text NULL,
        \`duration_seconds\` float NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        INDEX \`IDX_voices_user\` (\`user_id\`),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_voices_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `voices`');
  }
}
