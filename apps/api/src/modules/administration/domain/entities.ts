import { BaseEntity } from '@vet/shared';

export interface User extends BaseEntity {
  username: string;
  fullName: string;
  email?: string;
  passwordHash: string;
  passwordSalt: string;
  roleIds: string[];
  isActive: boolean;
  lastLoginAt?: string;
}

export type PublicUser = Omit<User, 'passwordHash' | 'passwordSalt'>;

export interface Role {
  id: string;
  code: string;
  name: string;
  permissions: string[];
}

export interface RefreshSession {
  sessionId: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt?: string;
  createdAt: string;
}

export interface ClinicSettings {
  clinicName: string;
  address: string;
  phone: string;
  email?: string;
  taxId?: string;
  currency: string;
  expirationAlertDays: number;
  allowNegativeStock: boolean;
  arcaEnabled: boolean;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  username: string;
  action: string;
  module: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

export interface BackupFileEntry {
  key: string;
  sizeBytes: number;
  sha256: string;
}

export interface BackupManifest {
  id: string;
  createdAt: string;
  createdBy: string;
  fileCount: number;
  totalBytes: number;
  globalSha256: string;
  prefix: string;
  files: BackupFileEntry[];
}
