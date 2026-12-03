import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateModelCatalogueAndVideoTasks1796137598075
  implements MigrationInterface
{
  name = 'CreateModelCatalogueAndVideoTasks1796137598075';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`ai_models\` (
        \`key\` varchar(191) NOT NULL,
        \`display_name\` varchar(255) NOT NULL,
        \`provider\` varchar(100) NOT NULL,
        \`model_id\` varchar(255) NOT NULL,
        \`capabilities\` json NOT NULL,
        \`input_modalities\` json NOT NULL,
        \`output_modalities\` json NOT NULL,
        \`is_free\` tinyint NOT NULL DEFAULT 0,
        \`adapter\` varchar(100) NOT NULL,
        \`provider_options\` json NOT NULL,
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`UQ_ai_models_model_id\` (\`model_id\`),
        PRIMARY KEY (\`key\`)
      ) ENGINE=InnoDB
    `);
    await queryRunner.query(`
      CREATE TABLE \`video_tasks\` (
        \`id\` varchar(36) NOT NULL,
        \`user_id\` int NOT NULL,
        \`video_file\` varchar(255) NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`UQ_video_tasks_user_video\` (\`user_id\`, \`video_file\`),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_video_tasks_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
    await queryRunner.query(`
      CREATE TABLE \`task_model_selections\` (
        \`task_id\` varchar(36) NOT NULL,
        \`capability\` varchar(16) NOT NULL,
        \`model_key\` varchar(191) NOT NULL,
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        INDEX \`IDX_task_model_selections_model_key\` (\`model_key\`),
        PRIMARY KEY (\`task_id\`, \`capability\`),
        CONSTRAINT \`FK_task_model_selections_task\` FOREIGN KEY (\`task_id\`) REFERENCES \`video_tasks\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_task_model_selections_model\` FOREIGN KEY (\`model_key\`) REFERENCES \`ai_models\` (\`key\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `task_model_selections`');
    await queryRunner.query('DROP TABLE `video_tasks`');
    await queryRunner.query('DROP TABLE `ai_models`');
  }
}
