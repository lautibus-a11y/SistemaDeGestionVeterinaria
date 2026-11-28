export interface CoordinatorExecutor {
  execute<T>(
    operationName: string,
    idempotencyKey: string | null,
    handler: () => Promise<T>
  ): Promise<T>;
}

/**
 * In-process sequential mutex executor used in unit/integration tests
 * and as a deterministic lock abstraction matching Durable Object single-thread semantics.
 */
export class InProcessCoordinator implements CoordinatorExecutor {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly idempotencyCache = new Map<string, unknown>();

  async execute<T>(
    operationName: string,
    idempotencyKey: string | null,
    handler: () => Promise<T>
  ): Promise<T> {
    const run = this.tail.then(async () => {
      const cacheKey = idempotencyKey ? `${operationName}:${idempotencyKey}` : null;
      if (cacheKey && this.idempotencyCache.has(cacheKey)) {
        return this.idempotencyCache.get(cacheKey) as T;
      }
      const result = await handler();
      if (cacheKey) {
        this.idempotencyCache.set(cacheKey, result);
      }
      return result;
    });
    this.tail = run.catch(() => undefined);
    return run;
  }
}
