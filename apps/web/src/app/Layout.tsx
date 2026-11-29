import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { PERMISSIONS } from '@vet/shared';
import {
  IconBox,
  IconDashboard,
  IconLogout,
  IconPaw,
  IconReceipt,
  IconSettings,
  IconWallet,
} from '../components/Icons.js';
import { useAuth } from '../shared/auth-context.js';
import { labelOf, ROLE_LABEL } from '../shared/labels.js';
import { PersistentSalePanel } from '../modules/sales/PersistentSalePanel.js';
import styles from './Layout.module.css';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  show: boolean;
}

export function Layout() {
  const { user, logout, can } = useAuth();

  const initials = (user?.fullName || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const navItems: NavItem[] = [
    {
      to: '/',
      label: 'Dashboard',
      shortLabel: 'Inicio',
      icon: <IconDashboard size={18} />,
      show: can(PERMISSIONS.DASHBOARD_READ),
    },
    {
      to: '/veterinary',
      label: 'Clínica y Calendario',
      shortLabel: 'Clínica',
      icon: <IconPaw size={18} />,
      show: can(PERMISSIONS.VET_READ),
    },
    {
      to: '/inventory',
      label: 'Inventario',
      shortLabel: 'Stock',
      icon: <IconBox size={18} />,
      show: can(PERMISSIONS.INVENTORY_READ),
    },
    {
      to: '/sales',
      label: 'Ventas y Cobros',
      shortLabel: 'Ventas',
      icon: <IconReceipt size={18} />,
      show: can(PERMISSIONS.SALES_READ),
    },
    {
      to: '/cash',
      label: 'Caja y Arqueo',
      shortLabel: 'Caja',
      icon: <IconWallet size={18} />,
      show: can(PERMISSIONS.CASH_READ),
    },
    {
      to: '/admin',
      label: 'Administración',
      shortLabel: 'Admin',
      icon: <IconSettings size={18} />,
      show:
        can(PERMISSIONS.ADMIN_USERS) ||
        can(PERMISSIONS.ADMIN_SETTINGS) ||
        can(PERMISSIONS.ADMIN_BACKUP),
    },
  ].filter((item) => item.show);

  return (
    <div className={styles.shell}>
      <header className={styles.mobileHeader}>
        <div className={styles.brand}>
          <div className={styles.brandMark}>
            <IconPaw size={18} />
          </div>
          <span>VetGestión</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={logout}
          aria-label="Cerrar sesión"
        >
          <IconLogout size={16} />
          <span>Salir</span>
        </button>
      </header>

      <div className={styles.bodyWrap}>
        <aside className={styles.sidebar} aria-label="Navegación principal">
          <div className={styles.sidebarBrand}>
            <div className={styles.brand}>
              <div className={styles.brandMark}>
                <IconPaw size={18} />
              </div>
              <div>
                <div style={{ lineHeight: 1.1 }}>VetGestión</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  Gestión Veterinaria
                </div>
              </div>
            </div>
          </div>

          <nav className={styles.navList}>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `${styles.sideLink} ${isActive ? styles.sideLinkActive : ''}`
                }
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className={styles.sidebarFooter}>
            <div className={styles.userPill}>
              <div className={styles.avatar}>{initials}</div>
              <div className={styles.userMeta}>
                <div className={styles.userName}>{user?.fullName}</div>
                <div className={styles.userRole}>{labelOf(ROLE_LABEL, user?.roleIds[0])}</div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={logout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <IconLogout size={16} />
            </button>
          </div>
        </aside>

        <main className={styles.main}>
          <Outlet />
        </main>
      </div>

      <PersistentSalePanel />

      <nav className={styles.bottomNav} aria-label="Navegación móvil">
        {navItems.slice(0, 5).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `${styles.bottomLink} ${isActive ? styles.bottomLinkActive : ''}`
            }
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
