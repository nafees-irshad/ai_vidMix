import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

@Entity('voices')
@Index('IDX_voices_user', ['userId'])
export class Voice {
  @PrimaryColumn({ length: 36 })
  id: string;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 8 })
  accent: string;

  @Column({ name: 'sample_file', length: 255 })
  sampleFile: string;

  @Column({ type: 'text', nullable: true })
  transcript: string | null;

  @Column({ name: 'duration_seconds', type: 'float' })
  durationSeconds: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
