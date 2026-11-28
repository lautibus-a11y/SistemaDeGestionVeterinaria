import { AppError, CashMovementType, PaymentMethod } from '@vet/shared';
import { CoordinatorExecutor } from '../../../shared/coordinator-client.js';
import { AuthUserContext } from '../../../shared/env.js';
import { currentYearMonth, generateId, nowIso } from '../../../shared/id.js';
import { AuditFn } from '../../veterinary/application/veterinary.service.js';
import { CashMovement, CashSession } from '../domain/entities.js';
import { CashRepositoryPort } from '../domain/ports.js';

function computeTotals(session: CashSession): {
  expectedCashAmount: number;
  totalsByMethod: Record<PaymentMethod, number>;
} {
  const totalsByMethod: Record<PaymentMethod, number> = {
    CASH: 0,
    DEBIT: 0,
    CREDIT: 0,
    TRANSFER: 0,
    OTHER: 0,
  };

  for (const m of session.movements) {
    const sign = m.type === 'EXPENSE' || m.type === 'REFUND' ? -1 : 1;
    totalsByMethod[m.method] += sign * m.amount;
  }

  return {
    expectedCashAmount: session.openingAmount + totalsByMethod.CASH,
    totalsByMethod,
  };
}

export class CashService {
  constructor(
    private readonly repo: CashRepositoryPort,
    private readonly coordinator: CoordinatorExecutor,
    private readonly recordAudit: AuditFn
  ) {}

  async getCurrentSession() {
    const session = await this.repo.getCurrentSession();
    if (!session) return null;
    return {
      ...session,
      ...computeTotals(session),
    };
  }

  async openSession(
    actor: AuthUserContext,
    idempotencyKey: string,
    openingAmount: number,
    notes?: string
  ): Promise<CashSession> {
    return this.coordinator.execute('openCashSession', idempotencyKey, async () => {
      const existing = await this.repo.getCurrentSession();
      if (existing && existing.status === 'OPEN') {
        throw AppError.conflict(
          'Ya existe una sesión de caja abierta.',
          'CASH_SESSION_ALREADY_OPEN'
        );
      }

      const session: CashSession = {
        id: generateId(),
        openedAt: nowIso(),
        openedBy: actor.userId,
        openedByName: actor.fullName,
        openingAmount,
        status: 'OPEN',
        notes: notes?.trim(),
        movements: [],
      };
      await this.repo.saveCurrentSession(session);
      await this.recordAudit({
        userId: actor.userId,
        username: actor.username,
        action: 'OPEN_CASH',
        module: 'cash',
        entityType: 'CashSession',
        entityId: session.id,
        metadata: { openingAmount },
      });
      return session;
    });
  }

  async recordManualMovement(
    actor: AuthUserContext,
    idempotencyKey: string,
    input: {
      type: Extract<CashMovementType, 'INCOME' | 'EXPENSE'>;
      category: string;
      method: PaymentMethod;
      amount: number;
      description: string;
    }
  ): Promise<CashMovement> {
    return this.coordinator.execute('recordCashMovement', idempotencyKey, async () => {
      const session = await this.repo.getCurrentSession();
      if (!session || session.status !== 'OPEN') {
        throw AppError.conflict(
          'Debe abrir la caja antes de registrar movimientos.',
          'CASH_SESSION_REQUIRED'
        );
      }

      const movement: CashMovement = {
        id: generateId(),
        cashSessionId: session.id,
        type: input.type,
        category: input.category.trim(),
        method: input.method,
        amount: input.amount,
        description: input.description.trim(),
        occurredAt: nowIso(),
        recordedBy: actor.userId,
        idempotencyKey,
      };
      session.movements.unshift(movement);
      await this.repo.saveCurrentSession(session);

      await this.recordAudit({
        userId: actor.userId,
        username: actor.username,
        action: `CASH_${input.type}`,
        module: 'cash',
        entityType: 'CashMovement',
        entityId: movement.id,
        metadata: { amount: input.amount, method: input.method },
      });

      return movement;
    });
  }

  /**
   * Used inside Sales WAL coordinator: requires an OPEN session and appends movements.
   */
  async appendSaleMovementsInTx(
    actorId: string,
    movementsInput: {
      type: Extract<CashMovementType, 'SALE_PAYMENT' | 'REFUND'>;
      method: PaymentMethod;
      amount: number;
      description: string;
      saleId: string;
      idempotencyKey?: string;
    }[]
  ): Promise<{ sessionId: string; movementIds: string[] }> {
    const session = await this.repo.getCurrentSession();
    if (!session || session.status !== 'OPEN') {
      throw AppError.conflict(
        'Debe abrir la caja para registrar cobros o reembolsos.',
        'CASH_SESSION_REQUIRED'
      );
    }

    const movementIds: string[] = [];
    const now = nowIso();
    for (const item of movementsInput) {
      const id = generateId();
      movementIds.push(id);
      session.movements.unshift({
        id,
        cashSessionId: session.id,
        type: item.type,
        category: item.type === 'REFUND' ? 'Anulación de venta' : 'Venta',
        method: item.method,
        amount: item.amount,
        description: item.description,
        referenceType: 'Sale',
        referenceId: item.saleId,
        occurredAt: now,
        recordedBy: actorId,
        idempotencyKey: item.idempotencyKey,
      });
    }

    await this.repo.saveCurrentSession(session);
    return { sessionId: session.id, movementIds };
  }

  async revertMovementsInTx(movementIds: string[]): Promise<void> {
    if (movementIds.length === 0) return;
    const session = await this.repo.getCurrentSession();
    if (!session) return;
    const idSet = new Set(movementIds);
    session.movements = session.movements.filter((m) => !idSet.has(m.id));
    await this.repo.saveCurrentSession(session);
  }

  async closeSession(
    actor: AuthUserContext,
    idempotencyKey: string,
    countedCashAmount: number,
    notes?: string
  ): Promise<CashSession> {
    return this.coordinator.execute('closeCashSession', idempotencyKey, async () => {
      const session = await this.repo.getCurrentSession();
      if (!session || session.status !== 'OPEN') {
        throw AppError.conflict('No hay una sesión de caja abierta.', 'CASH_SESSION_REQUIRED');
      }

      const { expectedCashAmount, totalsByMethod } = computeTotals(session);
      const closedAt = nowIso();
      const closedSession: CashSession = {
        ...session,
        closedAt,
        closedBy: actor.userId,
        expectedCashAmount,
        countedCashAmount,
        difference: countedCashAmount - expectedCashAmount,
        totalsByMethod,
        status: 'CLOSED',
        notes: notes !== undefined ? notes.trim() : session.notes,
      };

      await this.repo.appendClosedSession(currentYearMonth(closedAt), closedSession);
      await this.repo.saveCurrentSession(null);

      await this.recordAudit({
        userId: actor.userId,
        username: actor.username,
        action: 'CLOSE_CASH',
        module: 'cash',
        entityType: 'CashSession',
        entityId: closedSession.id,
        metadata: {
          expectedCashAmount,
          countedCashAmount,
          difference: closedSession.difference,
        },
      });

      return closedSession;
    });
  }

  async listClosedSessions(yearMonth: string): Promise<CashSession[]> {
    return this.repo.listClosedSessions(yearMonth);
  }

  async getEconomicReport(yearMonth: string) {
    const [closed, current] = await Promise.all([
      this.repo.listClosedSessions(yearMonth),
      this.repo.getCurrentSession(),
    ]);
    const allSessions = [...closed];
    if (current && currentYearMonth(current.openedAt) === yearMonth) {
      allSessions.unshift(current);
    }

    let totalIncomes = 0;
    let totalExpenses = 0;
    const byMethod: Record<PaymentMethod, number> = {
      CASH: 0,
      DEBIT: 0,
      CREDIT: 0,
      TRANSFER: 0,
      OTHER: 0,
    };

    for (const s of allSessions) {
      for (const m of s.movements) {
        if (m.type === 'EXPENSE' || m.type === 'REFUND') {
          totalExpenses += m.amount;
          byMethod[m.method] -= m.amount;
        } else {
          totalIncomes += m.amount;
          byMethod[m.method] += m.amount;
        }
      }
    }

    return {
      yearMonth,
      sessionCount: allSessions.length,
      totalIncomes,
      totalExpenses,
      netResult: totalIncomes - totalExpenses,
      byMethod,
    };
  }
}
