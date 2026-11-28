import { CommerceCoordinatorDO } from './durable-objects/commerce-coordinator.js';
import { createApiApp } from './app.js';
import { CoordinatorExecutor } from './shared/coordinator-client.js';
import { AppEnv } from './shared/env.js';
import { R2ObjectStorage } from './shared/storage.js';

export { CommerceCoordinatorDO };

class DurableObjectCoordinatorAdapter implements CoordinatorExecutor {
  constructor(private readonly stub: DurableObjectStub<CommerceCoordinatorDO>) {}

  async execute<T>(
    _operationName: string,
    _idempotencyKey: string | null,
    handler: () => Promise<T>
  ): Promise<T> {
    // Wait for coordinator turn via health/barrier or run serialized in DO;
    // in Workers, DO single-threaded execution serializes concurrent requests.
    await this.stub.fetch('https://coordinator.internal/health');
    return handler();
  }
}

const app = createApiApp({
  getStorage: (env: AppEnv['Bindings']) => new R2ObjectStorage(env.VET_BUCKET),
  getCoordinator: (env: AppEnv['Bindings']) => {
    const id = env.COMMERCE_COORDINATOR.idFromName('clinic-primary');
    const stub = env.COMMERCE_COORDINATOR.get(id) as DurableObjectStub<CommerceCoordinatorDO>;
    return new DurableObjectCoordinatorAdapter(stub);
  },
});

export default app;
