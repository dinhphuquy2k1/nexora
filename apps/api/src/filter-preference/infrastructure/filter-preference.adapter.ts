import { createDatabase, Prisma, type PrismaClient } from "@nexora/database";
import { lockWorkspaceSession } from "../../identity/infrastructure/lock-workspace-session";
import { ShipmentError } from "../../shipment/domain/shipment";
import { normalizeShipmentSearchTextBatch } from "../../shipment/infrastructure/queries/shipment-search.queries";
import {
  filterPreferenceConfiguration,
  filterPreferenceId,
} from "../application/filter-preference-input";
import type {
  FilterPreference,
  FilterPreferencePort,
  PreferenceActor,
  PreferenceDraft,
  PreferencePage,
} from "../application/filter-preference.port";
import {
  checkPreferenceRevision,
  FILTER_FEATURE,
  FILTER_SCHEMA_VERSION,
  FilterPreferenceError,
  invalidPreference,
  preferenceName,
  preferenceRevision,
} from "../domain/filter-preference";

type StoredPreference = Prisma.UserFilterPreferenceGetPayload<{
  omit: { userId: true };
}>;
const projection = Prisma.sql`
  id,
  feature_key AS "featureKey",
  name,
  schema_version AS "schemaVersion",
  configuration,
  revision,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export class FilterPreferenceAdapter implements FilterPreferencePort {
  private instance?: PrismaClient;

  constructor(private readonly url: string) {}

  private get client(): PrismaClient {
    return (this.instance ??= createDatabase(this.url));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.instance?.$disconnect();
  }

  private transaction<T>(
    actor: PreferenceActor,
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.client.$transaction(
      async (tx) => {
        await tx.$queryRaw`
        SELECT
          set_config('lock_timeout', '3s', true),
          set_config('statement_timeout', '4s', true)
      `;
        if (!(await lockWorkspaceSession(tx, actor)))
          throw new FilterPreferenceError("UNAUTHORIZED");
        return operation(tx);
      },
      { timeout: 8000 },
    );
  }

  async create(
    actor: PreferenceActor,
    draft: PreferenceDraft,
  ): Promise<FilterPreference> {
    return this.transaction(actor, async (tx) => {
      await this.validateDraft(tx, draft);
      const [row] = await tx.$queryRaw<StoredPreference[]>`
        INSERT INTO user_filter_preferences (
          user_id, feature_key, name, configuration
        ) VALUES (
          ${actor.userId}::uuid, ${FILTER_FEATURE}, ${draft.name}, ${draft.configuration.wire}::jsonb
        )
        RETURNING ${projection}
      `;
      return this.present(row);
    });
  }

  async list(
    actor: PreferenceActor,
    page: PreferencePage,
  ): Promise<{ preferences: FilterPreference[]; total: number }> {
    return this.transaction(actor, async (tx) => {
      const where = { userId: actor.userId, featureKey: FILTER_FEATURE };
      const total = await tx.userFilterPreference.count({ where });
      const rows = await tx.userFilterPreference.findMany({
        where,
        take: page.pageSize,
        skip: (page.page - 1) * page.pageSize,
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      });
      return { preferences: await this.checkedRows(tx, rows), total };
    });
  }

  async get(actor: PreferenceActor, id: string): Promise<FilterPreference> {
    return this.transaction(actor, async (tx) => {
      const row = await this.findOwned(tx, actor, id);
      const [checked] = await this.checkedRows(tx, [row]);
      return checked;
    });
  }

  async replace(
    actor: PreferenceActor,
    id: string,
    draft: PreferenceDraft & { revision: number },
  ): Promise<FilterPreference> {
    return this.transaction(actor, async (tx) => {
      const existing = await this.findOwned(tx, actor, id);
      if (existing.schemaVersion !== FILTER_SCHEMA_VERSION)
        throw new Error("Invalid stored filter preference");
      checkPreferenceRevision(existing.revision, draft.revision, true);
      await this.validateDraft(tx, draft);
      // Revision remains part of the mutation predicate under the owner lock.
      const [row] = await tx.$queryRaw<StoredPreference[]>`
        UPDATE user_filter_preferences
        SET name = ${draft.name},
          configuration = ${draft.configuration.wire}::jsonb,
          revision = revision + 1,
          updated_at = GREATEST(clock_timestamp(), updated_at + INTERVAL '1 millisecond')
        WHERE id = ${id}::uuid
          AND user_id = ${actor.userId}::uuid
          AND feature_key = ${FILTER_FEATURE}
          AND revision = ${draft.revision}
        RETURNING ${projection}
      `;
      if (!row) throw new Error("Incomplete filter preference replacement");
      return this.present(row);
    });
  }

  async delete(
    actor: PreferenceActor,
    id: string,
    revision: number,
  ): Promise<void> {
    await this.transaction(actor, async (tx) => {
      const current = await this.findOwned(tx, actor, id);
      checkPreferenceRevision(current.revision, revision);
      const deleted = await tx.userFilterPreference.deleteMany({
        where: {
          id,
          userId: actor.userId,
          featureKey: FILTER_FEATURE,
          revision,
        },
      });
      if (deleted.count !== 1)
        throw new Error("Incomplete filter preference deletion");
    });
  }

  private async findOwned(
    tx: Prisma.TransactionClient,
    actor: PreferenceActor,
    id: string,
  ) {
    const row = await tx.userFilterPreference.findFirst({
      where: { id, userId: actor.userId },
    });
    if (!row) throw new FilterPreferenceError("NOT_FOUND");
    if (row.featureKey !== FILTER_FEATURE)
      throw new Error("Invalid stored filter preference");
    return row;
  }

  private async validateDraft(
    tx: Prisma.TransactionClient,
    draft: PreferenceDraft,
  ) {
    try {
      await normalizeShipmentSearchTextBatch(tx, [draft.configuration.filters]);
    } catch (error) {
      if (error instanceof ShipmentError && error.code === "VALIDATION_ERROR")
        invalidPreference();
      throw error;
    }
  }

  private async checkedRows(
    tx: Prisma.TransactionClient,
    rows: StoredPreference[],
  ): Promise<FilterPreference[]> {
    const preferences = rows.map((row) => this.present(row));
    try {
      const configurations = rows.map(
        (row) => filterPreferenceConfiguration(row.configuration).filters,
      );
      await normalizeShipmentSearchTextBatch(tx, configurations);
    } catch (error) {
      if (
        (error instanceof ShipmentError ||
          error instanceof FilterPreferenceError) &&
        error.code === "VALIDATION_ERROR"
      )
        throw new Error("Invalid stored filter preference", { cause: error });
      throw error;
    }
    return preferences;
  }

  private present(row: StoredPreference): FilterPreference {
    const createdAt = row.createdAt.getTime();
    const updatedAt = row.updatedAt.getTime();
    try {
      if (
        row.schemaVersion !== FILTER_SCHEMA_VERSION ||
        row.featureKey !== FILTER_FEATURE ||
        preferenceName(row.name) !== row.name ||
        !Number.isFinite(createdAt) ||
        !Number.isFinite(updatedAt) ||
        updatedAt < createdAt
      )
        invalidPreference();
      filterPreferenceId(row.id);
      preferenceRevision(row.revision);
    } catch (error) {
      if (
        error instanceof FilterPreferenceError &&
        error.code === "VALIDATION_ERROR"
      )
        throw new Error("Invalid stored filter preference", { cause: error });
      throw error;
    }
    return {
      id: row.id,
      feature: FILTER_FEATURE,
      name: row.name,
      schemaVersion: row.schemaVersion,
      configuration: row.configuration,
      revision: row.revision,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
