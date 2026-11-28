export const PERMISSIONS = {
  ALL: '*',
  DASHBOARD_READ: 'dashboard:read',
  VET_READ: 'veterinary:read',
  VET_CLIENTS_WRITE: 'veterinary:clients:write',
  VET_PETS_WRITE: 'veterinary:pets:write',
  VET_CLINICAL_WRITE: 'veterinary:clinical:write',
  VET_APPOINTMENTS_WRITE: 'veterinary:appointments:write',
  INVENTORY_READ: 'inventory:read',
  INVENTORY_WRITE: 'inventory:write',
  INVENTORY_PURCHASE: 'inventory:purchase',
  INVENTORY_ADJUST: 'inventory:adjust',
  SALES_READ: 'sales:read',
  SALES_CREATE: 'sales:create',
  SALES_COLLECT: 'sales:collect',
  SALES_CANCEL: 'sales:cancel',
  CASH_READ: 'cash:read',
  CASH_OPERATE: 'cash:operate',
  CASH_CLOSE: 'cash:close',
  ADMIN_USERS: 'admin:users',
  ADMIN_ROLES: 'admin:roles',
  ADMIN_SETTINGS: 'admin:settings',
  ADMIN_AUDIT: 'admin:audit',
  ADMIN_BACKUP: 'admin:backup',
  REPORTS_READ: 'reports:read',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const DEFAULT_ROLE_DEFINITIONS: Record<
  'ADMIN' | 'VETERINARIAN' | 'RECEPTIONIST',
  { name: string; permissions: Permission[] }
> = {
  ADMIN: {
    name: 'Administrador',
    permissions: [PERMISSIONS.ALL],
  },
  VETERINARIAN: {
    name: 'Veterinario',
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.VET_READ,
      PERMISSIONS.VET_CLIENTS_WRITE,
      PERMISSIONS.VET_PETS_WRITE,
      PERMISSIONS.VET_CLINICAL_WRITE,
      PERMISSIONS.VET_APPOINTMENTS_WRITE,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.SALES_READ,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  RECEPTIONIST: {
    name: 'Recepcionista',
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.VET_READ,
      PERMISSIONS.VET_CLIENTS_WRITE,
      PERMISSIONS.VET_PETS_WRITE,
      PERMISSIONS.VET_APPOINTMENTS_WRITE,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.SALES_READ,
      PERMISSIONS.SALES_CREATE,
      PERMISSIONS.SALES_COLLECT,
      PERMISSIONS.CASH_READ,
      PERMISSIONS.CASH_OPERATE,
      PERMISSIONS.CASH_CLOSE,
    ],
  },
};

export function hasPermission(userPermissions: readonly string[], required: Permission): boolean {
  if (userPermissions.includes(PERMISSIONS.ALL)) {
    return true;
  }
  return userPermissions.includes(required);
}
