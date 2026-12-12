import { PrismaClient, createDatabase } from "@nexora/database";
import type {
  StoredBlob,
  FileCatalog,
} from "../../storage/application/file-storage.port";
export class DatabaseAdapter implements FileCatalog {
  private instance?: PrismaClient;
  constructor(private readonly url: string) {}
  get client(): PrismaClient {
    return (this.instance ??= createDatabase(this.url));
  }
  async isReady(): Promise<boolean> {
    try {
      // One catalog probe under the actual API login, using the authority
      // provisioned by db-runtime. This does not lock or read business rows.
      const [result] = await this.client.$queryRaw<{ compatible: boolean }[]>`
        SELECT (
          current_user = 'nexora_app' AND session_user = current_user
          AND pg_catalog.has_schema_privilege('public', 'USAGE')
          AND pg_catalog.has_table_privilege('public.users', 'SELECT')
          AND pg_catalog.has_any_column_privilege('public.users', 'UPDATE')
          AND pg_catalog.has_table_privilege('public.customers', 'SELECT')
          AND pg_catalog.has_any_column_privilege('public.customers', 'UPDATE')
          AND pg_catalog.has_table_privilege('public.shipments', 'SELECT')
          AND pg_catalog.has_column_privilege('public.shipments', 'customer_id', 'UPDATE')
          AND pg_catalog.has_column_privilege('public.shipments', 'updated_by_user_id', 'UPDATE')
          AND pg_catalog.has_column_privilege('public.shipments', 'updated_at', 'UPDATE')
        ) AS compatible
      `;
      return result?.compatible === true;
    } catch {
      return false;
    }
  }
  async register(blob: StoredBlob): Promise<void> {
    await this.client.storedFile.create({ data: blob });
  }
  async has(id: string): Promise<boolean> {
    return (await this.client.storedFile.count({ where: { id } })) > 0;
  }
  async onApplicationShutdown() {
    await this.instance?.$disconnect();
  }
}
