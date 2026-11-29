import { sha256Hex } from './crypto.js';
import { generateId, nowIso } from './id.js';
import { ObjectStoragePort } from './storage.js';

export type WalStatus =
  | 'PENDING'
  | 'COMMITTED'
  | 'COMPENSATING'
  | 'COMPENSATED'
  | 'FAILED_RECOVERY';

export interface WalRecord {
  operationId: string;
  operationType: string;
  idempotencyKey?: string;
  status: WalStatus;
  stepsCompleted: string[];
  payload: unknown;
  createdAt: string;
  updatedAt: string;
  errorMessage?: string;
}

export interface IdempotencyEntry<T = unknown> {
  key: string;
  operationName: string;
  response: T;
  createdAt: string;
}

export interface SagaStep<TContext> {
  name: string;
  execute: (ctx: TContext) => Promise<void>;
  compensate?: (ctx: TContext) => Promise<void>;
}

/**
 * Executes a multi-object R2 operation with persistent WAL, idempotency,
 * and automatic reverse compensation on partial failure.
 */
export async function runWithWal<TContext, TResult>(
  storage: ObjectStoragePort,
  options: {
    operationType: string;
    idempotencyKey?: string;
    context: TContext;
    steps: SagaStep<TContext>[];
    buildResult: (ctx: TContext) => TResult;
  }
): Promise<TResult> {
  let idemStorageKey: string | null = null;
  if (options.idempotencyKey) {
    const hash = await sha256Hex(`${options.operationType}:${options.idempotencyKey}`);
    idemStorageKey = `data/system/idempotency/${hash}.json`;
    const existing = await storage.getJson<IdempotencyEntry<TResult>>(idemStorageKey);
    if (existing) {
      return existing.data.response;
    }
  }

  const operationId = generateId();
  const walKey = `data/system/wal/${operationId}.json`;
  const wal: WalRecord = {
    operationId,
    operationType: options.operationType,
    idempotencyKey: options.idempotencyKey,
    status: 'PENDING',
    stepsCompleted: [],
    payload: options.context,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  await storage.putJson(walKey, wal);

  const completedSteps: SagaStep<TContext>[] = [];
  try {
    for (const step of options.steps) {
      await step.execute(options.context);
      completedSteps.push(step);
      wal.stepsCompleted.push(step.name);
    }

    const result = options.buildResult(options.context);
    wal.status = 'COMMITTED';
    wal.updatedAt = nowIso();

    if (idemStorageKey) {
      const idemEntry: IdempotencyEntry<TResult> = {
        key: options.idempotencyKey!,
        operationName: options.operationType,
        response: result,
        createdAt: nowIso(),
      };
      await Promise.all([
        storage.putJson(idemStorageKey, idemEntry),
        storage.putJson(walKey, wal),
      ]);
    } else {
      await storage.putJson(walKey, wal);
    }

    return result;
  } catch (err) {
    wal.status = 'COMPENSATING';
    wal.errorMessage = err instanceof Error ? err.message : String(err);
    wal.updatedAt = nowIso();
    await storage.putJson(walKey, wal).catch(() => undefined);

    let compensationFailed = false;
    for (let i = completedSteps.length - 1; i >= 0; i--) {
      const step = completedSteps[i];
      if (step?.compensate) {
        try {
          await step.compensate(options.context);
        } catch {
          compensationFailed = true;
        }
      }
    }

    wal.status = compensationFailed ? 'FAILED_RECOVERY' : 'COMPENSATED';
    wal.updatedAt = nowIso();
    await storage.putJson(walKey, wal).catch(() => undefined);

    throw err;
  }
}
