import { join } from 'node:path';

export type StorageKind = 'audio' | 'video' | 'output' | 'voice';

export const userDir = (kind: StorageKind, userId: number) =>
  join(process.cwd(), 'storage', kind, String(userId));
