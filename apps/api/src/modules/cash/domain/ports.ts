import { CashSession } from './entities.js';

export interface CashRepositoryPort {
  getCurrentSession(): Promise<CashSession | null>;
  saveCurrentSession(session: CashSession | null): Promise<void>;
  listClosedSessions(yearMonth: string): Promise<CashSession[]>;
  appendClosedSession(yearMonth: string, session: CashSession): Promise<void>;
}
