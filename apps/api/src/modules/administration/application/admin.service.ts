import { AppError } from '@vet/shared';
import {
  hashPassword,
  randomTokenHex,
  sha256Hex,
  signJwt,
  verifyPassword,
} from '../../../shared/crypto.js';
import { AuthUserContext } from '../../../shared/env.js';
import { generateId, nowIso } from '../../../shared/id.js';
import {
  AuditLog,
  BackupManifest,
  ClinicSettings,
  PublicUser,
  RefreshSession,
  Role,
  User,
} from '../domain/entities.js';
import { AdminRepositoryPort } from '../domain/ports.js';

function toPublicUser(user: User): PublicUser {
  const { passwordHash: _ph, passwordSalt: _ps, ...rest } = user;
  return rest;
}

export class AdminService {
  constructor(
    private readonly repo: AdminRepositoryPort,
    private readonly jwtSecret: string
  ) {}

  private async resolvePermissions(roleIds: string[]): Promise<string[]> {
    const roles = await this.repo.getRoles();
    const permSet = new Set<string>();
    for (const role of roles) {
      if (roleIds.includes(role.id) || roleIds.includes(role.code)) {
        for (const p of role.permissions) {
          permSet.add(p);
        }
      }
    }
    return Array.from(permSet);
  }

  private async issueTokens(user: User): Promise<{
    accessToken: string;
    refreshToken: string;
    sessionId: string;
    user: PublicUser;
    permissions: string[];
  }> {
    const permissions = await this.resolvePermissions(user.roleIds);
    const accessToken = await signJwt(
      {
        sub: user.id,
        username: user.username,
        fullName: user.fullName,
        roleIds: user.roleIds,
        permissions,
      },
      this.jwtSecret,
      900
    );

    const sessionId = generateId();
    const rawRefresh = `${sessionId}.${randomTokenHex(32)}`;
    const tokenHash = await sha256Hex(rawRefresh);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const session: RefreshSession = {
      sessionId,
      userId: user.id,
      tokenHash,
      expiresAt,
      createdAt: nowIso(),
    };
    await this.repo.saveSession(session);

    return {
      accessToken,
      refreshToken: rawRefresh,
      sessionId,
      user: toPublicUser(user),
      permissions,
    };
  }

  async hasAnyUser(): Promise<boolean> {
    const users = await this.repo.getUsers();
    return users.length > 0;
  }

  async bootstrapAdmin(input: {
    username: string;
    fullName: string;
    password: string;
    email?: string;
    clinicName?: string;
  }): Promise<{ accessToken: string; refreshToken: string; user: PublicUser; permissions: string[] }> {
    const existing = await this.repo.getUsers();
    if (existing.length > 0) {
      throw AppError.conflict('El sistema ya fue inicializado con un administrador.');
    }

    await this.repo.getRoles();
    if (input.clinicName) {
      const settings = await this.repo.getSettings();
      await this.repo.saveSettings({
        ...settings,
        clinicName: input.clinicName,
        updatedAt: nowIso(),
      });
    }

    const { hash, salt } = await hashPassword(input.password);
    const now = nowIso();
    const adminUser: User = {
      id: generateId(),
      version: 1,
      username: input.username.trim().toLowerCase(),
      fullName: input.fullName.trim(),
      email: input.email?.trim(),
      passwordHash: hash,
      passwordSalt: salt,
      roleIds: ['admin'],
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: 'system',
    };

    await this.repo.saveUsers([adminUser]);
    await this.recordAudit({
      userId: adminUser.id,
      username: adminUser.username,
      action: 'BOOTSTRAP_ADMIN',
      module: 'administration',
      entityType: 'User',
      entityId: adminUser.id,
    });

    return this.issueTokens(adminUser);
  }

  async login(
    username: string,
    password: string
  ): Promise<{ accessToken: string; refreshToken: string; user: PublicUser; permissions: string[] }> {
    const users = await this.repo.getUsers();
    const normalized = username.trim().toLowerCase();
    const user = users.find((u) => u.username === normalized);
    if (!user || !user.isActive) {
      throw AppError.unauthorized('Credenciales inválidas.');
    }
    const valid = await verifyPassword(password, user.passwordHash, user.passwordSalt);
    if (!valid) {
      await this.recordAudit({
        userId: user.id,
        username: user.username,
        action: 'LOGIN_FAILED',
        module: 'administration',
        entityType: 'User',
        entityId: user.id,
      });
      throw AppError.unauthorized('Credenciales inválidas.');
    }

    user.lastLoginAt = nowIso();
    user.updatedAt = nowIso();
    await this.repo.saveUsers(users);

    await this.recordAudit({
      userId: user.id,
      username: user.username,
      action: 'LOGIN_SUCCESS',
      module: 'administration',
      entityType: 'User',
      entityId: user.id,
    });

    return this.issueTokens(user);
  }

  async refreshSession(
    rawRefreshToken: string
  ): Promise<{ accessToken: string; refreshToken: string; user: PublicUser; permissions: string[] }> {
    const [sessionId] = rawRefreshToken.split('.');
    if (!sessionId) {
      throw AppError.unauthorized('Refresh token inválido.');
    }
    const session = await this.repo.getSession(sessionId);
    if (!session || session.revokedAt || new Date(session.expiresAt).getTime() < Date.now()) {
      throw AppError.unauthorized('Sesión expirada o revocada.');
    }

    const incomingHash = await sha256Hex(rawRefreshToken);
    if (incomingHash !== session.tokenHash) {
      session.revokedAt = nowIso();
      await this.repo.saveSession(session);
      throw AppError.unauthorized('Token reutilizado o inválido; sesión revocada.');
    }

    session.revokedAt = nowIso();
    await this.repo.saveSession(session);

    const users = await this.repo.getUsers();
    const user = users.find((u) => u.id === session.userId && u.isActive);
    if (!user) {
      throw AppError.unauthorized('Usuario inactivo.');
    }

    return this.issueTokens(user);
  }

  async logout(rawRefreshToken?: string): Promise<void> {
    if (!rawRefreshToken) return;
    const [sessionId] = rawRefreshToken.split('.');
    if (!sessionId) return;
    const session = await this.repo.getSession(sessionId);
    if (session && !session.revokedAt) {
      session.revokedAt = nowIso();
      await this.repo.saveSession(session);
    }
  }

  async listUsers(): Promise<PublicUser[]> {
    const users = await this.repo.getUsers();
    return users.map(toPublicUser);
  }

  async createUser(
    actor: AuthUserContext,
    input: {
      username: string;
      fullName: string;
      password: string;
      email?: string;
      roleIds: string[];
    }
  ): Promise<PublicUser> {
    const users = await this.repo.getUsers();
    const normalized = input.username.trim().toLowerCase();
    if (users.some((u) => u.username === normalized)) {
      throw AppError.conflict('El nombre de usuario ya existe.');
    }

    const roles = await this.repo.getRoles();
    const validRoleIds = new Set(roles.map((r) => r.id));
    if (input.roleIds.some((id) => !validRoleIds.has(id))) {
      throw AppError.badRequest('Uno o más roles indicados no existen.');
    }

    const { hash, salt } = await hashPassword(input.password);
    const now = nowIso();
    const newUser: User = {
      id: generateId(),
      version: 1,
      username: normalized,
      fullName: input.fullName.trim(),
      email: input.email?.trim(),
      passwordHash: hash,
      passwordSalt: salt,
      roleIds: input.roleIds,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: actor.userId,
    };

    users.push(newUser);
    await this.repo.saveUsers(users);
    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'CREATE_USER',
      module: 'administration',
      entityType: 'User',
      entityId: newUser.id,
      metadata: { targetUsername: newUser.username, roleIds: newUser.roleIds },
    });

    return toPublicUser(newUser);
  }

  async updateUser(
    actor: AuthUserContext,
    targetId: string,
    input: {
      fullName?: string;
      email?: string;
      roleIds?: string[];
      isActive?: boolean;
      password?: string;
    }
  ): Promise<PublicUser> {
    const users = await this.repo.getUsers();
    const idx = users.findIndex((u) => u.id === targetId);
    if (idx === -1) {
      throw AppError.notFound('Usuario no encontrado.');
    }
    const target = users[idx]!;

    const nextIsActive = input.isActive ?? target.isActive;
    const nextRoleIds = input.roleIds ?? target.roleIds;
    const willBeActiveAdmin = nextIsActive && nextRoleIds.includes('admin');
    const otherActiveAdmins = users.filter(
      (u) => u.id !== targetId && u.isActive && u.roleIds.includes('admin')
    );
    if (!willBeActiveAdmin && otherActiveAdmins.length === 0) {
      throw AppError.conflict('No se puede desactivar ni quitar permisos al último administrador activo.');
    }

    if (input.password) {
      const { hash, salt } = await hashPassword(input.password);
      target.passwordHash = hash;
      target.passwordSalt = salt;
    }

    target.fullName = input.fullName?.trim() ?? target.fullName;
    target.email = input.email !== undefined ? input.email.trim() : target.email;
    target.roleIds = nextRoleIds;
    target.isActive = nextIsActive;
    target.version += 1;
    target.updatedAt = nowIso();

    users[idx] = target;
    await this.repo.saveUsers(users);

    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'UPDATE_USER',
      module: 'administration',
      entityType: 'User',
      entityId: target.id,
      metadata: { isActive: target.isActive, roleIds: target.roleIds },
    });

    return toPublicUser(target);
  }

  async listRoles(): Promise<Role[]> {
    return this.repo.getRoles();
  }

  async updateRolePermissions(
    actor: AuthUserContext,
    roleId: string,
    permissions: string[]
  ): Promise<Role> {
    const roles = await this.repo.getRoles();
    const idx = roles.findIndex((r) => r.id === roleId);
    if (idx === -1) {
      throw AppError.notFound('Rol no encontrado.');
    }
    const role = roles[idx]!;
    if (role.code === 'ADMIN') {
      throw AppError.conflict('No se pueden restringir los permisos del rol ADMIN.');
    }
    role.permissions = Array.from(new Set(permissions));
    roles[idx] = role;
    await this.repo.saveRoles(roles);

    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'UPDATE_ROLE',
      module: 'administration',
      entityType: 'Role',
      entityId: role.id,
      metadata: { permissions: role.permissions },
    });

    return role;
  }

  async getSettings(): Promise<ClinicSettings> {
    return this.repo.getSettings();
  }

  async updateSettings(
    actor: AuthUserContext,
    patch: Partial<Omit<ClinicSettings, 'updatedAt'>>
  ): Promise<ClinicSettings> {
    const current = await this.repo.getSettings();
    const updated: ClinicSettings = {
      ...current,
      ...patch,
      updatedAt: nowIso(),
    };
    await this.repo.saveSettings(updated);
    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'UPDATE_SETTINGS',
      module: 'administration',
      entityType: 'ClinicSettings',
    });
    return updated;
  }

  async recordAudit(input: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void> {
    await this.repo.appendAuditLog({
      id: generateId(),
      timestamp: nowIso(),
      ...input,
    });
  }

  async listAuditLogs(yearMonth: string): Promise<AuditLog[]> {
    return this.repo.listAuditLogs(yearMonth);
  }

  async createBackup(actor: AuthUserContext): Promise<BackupManifest> {
    const manifest = await this.repo.createBackup(actor.userId);
    await this.recordAudit({
      userId: actor.userId,
      username: actor.username,
      action: 'CREATE_BACKUP',
      module: 'administration',
      entityType: 'BackupManifest',
      entityId: manifest.id,
      metadata: { fileCount: manifest.fileCount, totalBytes: manifest.totalBytes },
    });
    return manifest;
  }

  async listBackups(): Promise<BackupManifest[]> {
    return this.repo.listBackupManifests();
  }

  async verifyBackup(backupId: string) {
    return this.repo.verifyBackup(backupId);
  }
}
