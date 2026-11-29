export interface AuthUserContext {
  userId: string;
  username: string;
  fullName: string;
  roleIds: string[];
  permissions: string[];
}

export interface Bindings {
  VET_BUCKET: R2Bucket;
  COMMERCE_COORDINATOR: DurableObjectNamespace;
  ASSETS?: Fetcher;
  ALLOWED_ORIGIN: string;
  JWT_SECRET: string;
  REFRESH_SECRET: string;
  ENVIRONMENT?: string;
  DISABLE_AUTH?: string;
}

export interface Variables {
  authUser?: AuthUserContext;
}

export type AppEnv = {
  Bindings: Bindings;
  Variables: Variables;
};
