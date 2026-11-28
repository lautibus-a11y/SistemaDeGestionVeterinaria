import {
  AuditLog,
  BackupManifest,
  ClinicSettings,
  RefreshSession,
  Role,
  User,
} from './entities.js';

export interface AdminRepositoryPort {
  getUsers(): Promise<User[]>;
  saveUsers(users: User[]): Promise<void>;
  getRoles(): Promise<Role[]>;
  saveRoles(roles: Role[]): Promise<void>;
  getSettings(): Promise<ClinicSettings>;
  saveSettings(settings: ClinicSettings): Promise<void>;
  getSession(sessionId: string): Promise<RefreshSession | null>;
  saveSession(session: RefreshSession): Promise<void>;
  appendAuditLog(entry: AuditLog): Promise<void>;
  listAuditLogs(yearMonth: string): Promise<AuditLog[]>;
  listBackupManifests(): Promise<BackupManifest[]>;
  createBackup(createdBy: string): Promise<BackupManifest>;
  verifyBackup(backupId: string): Promise<{ valid: boolean; checkedFiles: number; mismatches: string[] }>;
}
