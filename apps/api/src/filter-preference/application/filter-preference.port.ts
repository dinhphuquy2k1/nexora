import type { filterPreferenceConfiguration } from "./filter-preference-input";

export type PreferenceActor = { userId: string; sessionId: string };
export type PreferencePage = { page: number; pageSize: number };
export type PreferenceDraft = {
  name: string;
  configuration: ReturnType<typeof filterPreferenceConfiguration>;
};
export type FilterPreference = {
  id: string;
  feature: "retail";
  name: string;
  schemaVersion: number;
  configuration: unknown;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
};

export abstract class FilterPreferencePort {
  abstract create(
    actor: PreferenceActor,
    draft: PreferenceDraft,
  ): Promise<FilterPreference>;
  abstract list(
    actor: PreferenceActor,
    page: PreferencePage,
  ): Promise<{ preferences: FilterPreference[]; total: number }>;
  abstract get(actor: PreferenceActor, id: string): Promise<FilterPreference>;
  abstract replace(
    actor: PreferenceActor,
    id: string,
    draft: PreferenceDraft & { revision: number },
  ): Promise<FilterPreference>;
  abstract delete(
    actor: PreferenceActor,
    id: string,
    revision: number,
  ): Promise<void>;
}
