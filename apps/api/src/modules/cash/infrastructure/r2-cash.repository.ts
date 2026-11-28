import { ObjectStoragePort, updateJsonWithOcc } from '../../../shared/storage.js';
import { CashSession } from '../domain/entities.js';
import { CashRepositoryPort } from '../domain/ports.js';

const CURRENT_SESSION_KEY = 'data/cash/current-session.json';

export class R2CashRepository implements CashRepositoryPort {
  constructor(private readonly storage: ObjectStoragePort) {}

  async getCurrentSession(): Promise<CashSession | null> {
    const obj = await this.storage.getJson<CashSession | null>(CURRENT_SESSION_KEY);
    return obj?.data ?? null;
  }

  async saveCurrentSession(session: CashSession | null): Promise<void> {
    await updateJsonWithOcc<CashSession | null>(
      this.storage,
      CURRENT_SESSION_KEY,
      () => null,
      () => session
    );
  }

  async listClosedSessions(yearMonth: string): Promise<CashSession[]> {
    const obj = await this.storage.getJson<CashSession[]>(`data/cash/sessions/${yearMonth}.json`);
    return obj?.data ?? [];
  }

  async appendClosedSession(yearMonth: string, session: CashSession): Promise<void> {
    await updateJsonWithOcc<CashSession[]>(
      this.storage,
      `data/cash/sessions/${yearMonth}.json`,
      () => [],
      (list) => [session, ...list]
    );
  }
}
