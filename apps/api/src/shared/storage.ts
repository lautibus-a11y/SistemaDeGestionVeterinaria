import { AppError } from '@vet/shared';

export interface StoredObject<T> {
  data: T;
  etag: string;
}

export interface BinaryObject {
  body: ArrayBuffer;
  contentType: string;
  etag: string;
}

export interface ObjectStoragePort {
  getJson<T>(key: string): Promise<StoredObject<T> | null>;
  putJson<T>(key: string, data: T, options?: { etagMatches?: string }): Promise<string>;
  getBinary(key: string): Promise<BinaryObject | null>;
  putBinary(key: string, body: ArrayBuffer, contentType: string): Promise<string>;
  delete(key: string): Promise<void>;
  listKeys(prefix: string): Promise<string[]>;
}

export class R2ObjectStorage implements ObjectStoragePort {
  constructor(private readonly bucket: R2Bucket) {}

  async getJson<T>(key: string): Promise<StoredObject<T> | null> {
    const obj = await this.bucket.get(key);
    if (!obj) {
      return null;
    }
    const text = await obj.text();
    return {
      data: JSON.parse(text) as T,
      etag: obj.etag,
    };
  }

  async putJson<T>(key: string, data: T, options?: { etagMatches?: string }): Promise<string> {
    const payload = JSON.stringify(data);
    const putOptions: R2PutOptions = {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    };
    if (options?.etagMatches) {
      putOptions.onlyIf = { etagMatches: options.etagMatches };
    }
    const result = await this.bucket.put(key, payload, putOptions);
    if (!result) {
      throw new AppError(
        'PRECONDITION_FAILED',
        `Conflicto de concurrencia optimista al escribir ${key}.`,
        412
      );
    }
    return result.etag;
  }

  async getBinary(key: string): Promise<BinaryObject | null> {
    const obj = await this.bucket.get(key);
    if (!obj) {
      return null;
    }
    return {
      body: await obj.arrayBuffer(),
      contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
      etag: obj.etag,
    };
  }

  async putBinary(key: string, body: ArrayBuffer, contentType: string): Promise<string> {
    const result = await this.bucket.put(key, body, {
      httpMetadata: { contentType },
    });
    if (!result) {
      throw new AppError('INTERNAL_ERROR', `No se pudo guardar el archivo ${key}.`, 500);
    }
    return result.etag;
  }

  async delete(key: string): Promise<void> {
    await this.bucket.delete(key);
  }

  async listKeys(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let cursor: string | undefined;
    do {
      const listed = await this.bucket.list({ prefix, cursor });
      for (const obj of listed.objects) {
        keys.push(obj.key);
      }
      cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
    return keys;
  }
}

export class InMemoryObjectStorage implements ObjectStoragePort {
  private readonly store = new Map<string, { raw: Uint8Array; contentType: string; etag: string }>();
  private versionCounter = 0;
  public failNextWriteForPrefix: string | null = null;

  async getJson<T>(key: string): Promise<StoredObject<T> | null> {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    const text = new TextDecoder().decode(entry.raw);
    return {
      data: JSON.parse(text) as T,
      etag: entry.etag,
    };
  }

  async putJson<T>(key: string, data: T, options?: { etagMatches?: string }): Promise<string> {
    if (this.failNextWriteForPrefix && key.startsWith(this.failNextWriteForPrefix)) {
      this.failNextWriteForPrefix = null;
      throw new Error(`Simulated R2 write failure on ${key}`);
    }
    const existing = this.store.get(key);
    if (options?.etagMatches && (!existing || existing.etag !== options.etagMatches)) {
      throw new AppError(
        'PRECONDITION_FAILED',
        `Conflicto de concurrencia optimista al escribir ${key}.`,
        412
      );
    }
    this.versionCounter += 1;
    const etag = `etag-${this.versionCounter}`;
    const raw = new TextEncoder().encode(JSON.stringify(data));
    this.store.set(key, { raw, contentType: 'application/json', etag });
    return etag;
  }

  async getBinary(key: string): Promise<BinaryObject | null> {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    return {
      body: entry.raw.slice().buffer,
      contentType: entry.contentType,
      etag: entry.etag,
    };
  }

  async putBinary(key: string, body: ArrayBuffer, contentType: string): Promise<string> {
    this.versionCounter += 1;
    const etag = `etag-${this.versionCounter}`;
    this.store.set(key, { raw: new Uint8Array(body.slice(0)), contentType, etag });
    return etag;
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async listKeys(prefix: string): Promise<string[]> {
    return Array.from(this.store.keys()).filter((k) => k.startsWith(prefix));
  }
}

export async function updateJsonWithOcc<T>(
  storage: ObjectStoragePort,
  key: string,
  defaultValue: () => T,
  updater: (current: T) => T | Promise<T>,
  maxRetries = 3
): Promise<T> {
  let attempt = 0;
  while (attempt < maxRetries) {
    attempt += 1;
    const existing = await storage.getJson<T>(key);
    const current = existing ? existing.data : defaultValue();
    const updated = await updater(current);
    try {
      await storage.putJson(key, updated, existing ? { etagMatches: existing.etag } : undefined);
      return updated;
    } catch (error) {
      if (error instanceof AppError && error.code === 'PRECONDITION_FAILED' && attempt < maxRetries) {
        continue;
      }
      throw error;
    }
  }
  throw new AppError('CONFLICT', `No se pudo actualizar ${key} tras ${maxRetries} intentos.`, 409);
}
