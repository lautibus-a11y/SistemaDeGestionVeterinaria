import { DurableObject } from 'cloudflare:workers';
import { Bindings } from '../shared/env.js';

/**
 * Single-instance Durable Object for the veterinary clinic that serializes
 * concurrent commercial mutations (Inventory, Sales, Cash) so R2 read-modify-write
 * operations never race against each other.
 */
export class CommerceCoordinatorDO extends DurableObject<Bindings> {
  private tail: Promise<void> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: Bindings) {
    super(ctx, env);
  }

  async runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    let result!: T;
    const next = this.tail.then(async () => {
      result = await fn();
    });
    this.tail = next.catch(() => undefined);
    await next;
    return result;
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({ status: 'ok', coordinator: 'CommerceCoordinatorDO' });
    }
    return new Response('Use RPC or Worker-local serialization', { status: 400 });
  }
}
