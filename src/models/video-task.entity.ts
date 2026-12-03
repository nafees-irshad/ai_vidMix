import {
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  Column,
} from 'typeorm';

@Entity('video_tasks')
@Index('UQ_video_tasks_user_video', ['userId', 'videoFile'], { unique: true })
export class VideoTask {
  @PrimaryColumn({ length: 36 })
  id: string;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ name: 'video_file', length: 255 })
  videoFile: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
