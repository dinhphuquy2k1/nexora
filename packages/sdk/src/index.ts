import createClient, { type Middleware } from "openapi-fetch";
import type { paths } from "./generated/api";
export type { paths, components } from "./generated/api";
export type { Middleware };
export { createRequestSignal } from "./transport.ts";

interface NexoraClientOptions {
  fetch?: (request: Request) => Promise<Response>;
}

export const createNexoraClient = (
  baseUrl = "",
  options: NexoraClientOptions = {},
) =>
  createClient<paths>({
    baseUrl,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
export type NexoraClient = ReturnType<typeof createNexoraClient>;
