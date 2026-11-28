import { DEFAULT_ROLE_DEFINITIONS } from '@vet/shared';
import { sha256Hex } from '../../../shared/crypto.js';
import { currentYearMonth, generateId, nowIso } from '../../../shared/id.js';
import { ObjectStoragePort, updateJsonWithOcc } from '../../../shared/storage.js';
import {
  AuditLog,
  BackupFileEntry,
  BackupManifest,
  ClinicSettings,
  RefreshSession,
  Role,
  User,
} from '../domain/entities.js';
import { AdminRepositoryPort } from '../domain/ports.js';

const USERS_KEY = 'data/admin/users.json';
const ROLES_KEY = 'data/admin/roles.json';
const SETTINGS_KEY = 'data/admin/settings.json';
const BACKUPS_INDEX_KEY = 'data/admin/backups-index.json';

function defaultRoles(): Role[] {
  return Object.entries(DEFAULT_ROLE_DEFINITIONS).map(([code, def]) => ({
    id: code.toLowerCase(),
    code,
    name: def.name,
    permissions: [...def.permissions],
  }));
}

function defaultSettings(): ClinicSettings {
  return {
    clinicName: 'Clínica Veterinaria',
    address: '',
    phone: '',
    currency: 'ARS',
    expirationAlertDays: 30,
    allowNegativeStock: false,
    arcaEnabled: false,
    updatedAt: nowIso(),
  };
}

export class R2AdminRepository implements AdminRepositoryPort {
  constructor(private readonly storage: ObjectStoragePort) {}

  async getUsers(): Promise<User[]> {
    const obj = await this.storage.getJson<User[]>(USERS_KEY);
    return obj?.data ?? [];
  }

  async saveUsers(users: User[]): Promise<void> {
    await updateJsonWithOcc(
      this.storage,
      USERS_KEY,
      () => [] as User[],
      () => users
    );
  }

  async getRoles(): Promise<Role[]> {
    const obj = await this.storage.getJson<Role[]>(ROLES_KEY);
    if (obj) {
      return obj.data;
    }
    const defaults = defaultRoles();
    await this.storage.putJson(ROLES_KEY, defaults);
    return defaults;
  }

  async saveRoles(roles: Role[]): Promise<void> {
    await updateJsonWithOcc(
      this.storage,
      ROLES_KEY,
      defaultRoles,
      () => roles
    );
  }

  async getSettings(): Promise<ClinicSettings> {
    const obj = await this.storage.getJson<ClinicSettings>(SETTINGS_KEY);
    if (obj) {
      return obj.data;
    }
    const defaults = defaultSettings();
    await this.storage.putJson(SETTINGS_KEY, defaults);
    return defaults;
  }

  async saveSettings(settings: ClinicSettings): Promise<void> {
    await updateJsonWithOcc(
      this.storage,
      SETTINGS_KEY,
      defaultSettings,
      () => settings
    );
  }

  async getSession(sessionId: string): Promise<RefreshSession | null> {
    const obj = await this.storage.getJson<RefreshSession>(`data/admin/sessions/${sessionId}.json`);
    return obj?.data ?? null;
  }

  async saveSession(session: RefreshSession): Promise<void> {
    await this.storage.putJson(`data/admin/sessions/${session.sessionId}.json`, session);
  }

  async appendAuditLog(entry: AuditLog): Promise<void> {
    const ym = currentYearMonth(entry.timestamp);
    const key = `data/admin/audit/${ym}.json`;
    await updateJsonWithOcc<AuditLog[]>(
      this.storage,
      key,
      () => [],
      (current) => [...current, entry]
    );
  }

  async listAuditLogs(yearMonth: string): Promise<AuditLog[]> {
    const obj = await this.storage.getJson<AuditLog[]>(`data/admin/audit/${yearMonth}.json`);
    return obj?.data ?? [];
  }

  async listBackupManifests(): Promise<BackupManifest[]> {
    const obj = await this.storage.getJson<BackupManifest[]>(BACKUPS_INDEX_KEY);
    return obj?.data ?? [];
  }

  async createBackup(createdBy: string): Promise<BackupManifest> {
    const id = generateId();
    const createdAt = nowIso();
    const prefix = `backups/${createdAt.replace(/[:.]/g, '-')}-${id.slice(0, 8)}`;
    const keys = await this.storage.listKeys('data/');

    const files: BackupFileEntry[] = [];
    let totalBytes = 0;

    for (const key of keys) {
      const bin = await this.storage.getBinary(key);
      if (!bin) continue;
      const hash = await sha256Hex(bin.body);
      const destKey = `${prefix}/${key}`;
      await this.storage.putBinary(destKey, bin.body, bin.contentType);
      files.push({ key, sizeBytes: bin.body.byteLength, sha256: hash });
      totalBytes += bin.body.byteLength;
    }

    const globalSha256 = await sha256Hex(
      files.map((f) => `${f.key}:${f.sha256}`).sort().join('\n')
    );

    const manifest: BackupManifest = {
      id,
      createdAt,
      createdBy,
      fileCount: files.length,
      totalBytes,
      globalSha256,
      prefix,
      files,
    };

    await this.storage.putJson(`${prefix}/manifest.json`, manifest);
    await updateJsonWithOcc<BackupManifest[]>(
      this.storage,
      BACKUPS_INDEX_KEY,
      () => [],
      (current) => [manifest, ...current]
    );

    return manifest;
  }

  async verifyBackup(
    backupId: string
  ): Promise<{ valid: boolean; checkedFiles: number; mismatches: string[] }> {
    const manifests = await this.listBackupManifests();
    const manifest = manifests.find((m) => m.id === backupId);
    if (!manifest) {
      return { valid: false, checkedFiles: 0, mismatches: ['Manifest no encontrado'] };
    }

    const mismatches: string[] = [];
    for (const file of manifest.files) {
      const bin = await this.storage.getBinary(`${manifest.prefix}/${file.key}`);
      if (!bin) {
        mismatches.push(`Falta archivo: ${file.key}`);
        continue;
      }
      const actualHash = await sha256Hex(bin.body);
      if (actualHash !== file.sha256) {
        mismatches.push(`Checksum inválido: ${file.key}`);
      }
    }

    return {
      valid: mismatches.length === 0,
      checkedFiles: manifest.files.length,
      mismatches,
    };
  }
}
