import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { GENERIC_ERROR_MESSAGE } from "../../common/http/error-messages";
import { FilterPreferenceError } from "../domain/filter-preference";
import {
  createFilterPreferenceInput,
  deleteFilterPreferenceInput,
  filterPreferenceId,
  filterPreferencePage,
  replaceFilterPreferenceInput,
} from "./filter-preference-input";
import {
  FilterPreferencePort,
  type PreferenceActor,
} from "./filter-preference.port";

const errors = {
  VALIDATION_ERROR: {
    status: HttpStatus.BAD_REQUEST,
    message: GENERIC_ERROR_MESSAGE,
  },
  UNAUTHORIZED: {
    status: HttpStatus.UNAUTHORIZED,
    message: GENERIC_ERROR_MESSAGE,
  },
  NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: GENERIC_ERROR_MESSAGE },
  REVISION_CONFLICT: {
    status: HttpStatus.CONFLICT,
    message: "Phiên bản bộ lọc đã thay đổi hoặc đạt giới hạn.",
  },
} satisfies Record<
  FilterPreferenceError["code"],
  { status: number; message: string }
>;

@Injectable()
export class FilterPreferenceService {
  constructor(private readonly port: FilterPreferencePort) {}

  private async run<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (!(error instanceof FilterPreferenceError)) throw error;
      const { status, message } = errors[error.code];
      throw new HttpException({ code: error.code, message }, status);
    }
  }

  create(actor: PreferenceActor, input: unknown) {
    return this.run(async () => ({
      preference: await this.port.create(
        actor,
        createFilterPreferenceInput(input),
      ),
    }));
  }

  list(actor: PreferenceActor, input: unknown) {
    return this.run(async () => {
      const page = filterPreferencePage(input);
      const { preferences, total } = await this.port.list(actor, page);
      return {
        preferences,
        pagination: {
          ...page,
          total,
          totalPages: Math.ceil(total / page.pageSize),
        },
      };
    });
  }

  get(actor: PreferenceActor, id: unknown) {
    return this.run(async () => ({
      preference: await this.port.get(actor, filterPreferenceId(id)),
    }));
  }

  replace(actor: PreferenceActor, id: unknown, input: unknown) {
    return this.run(async () => ({
      preference: await this.port.replace(
        actor,
        filterPreferenceId(id),
        replaceFilterPreferenceInput(input),
      ),
    }));
  }

  delete(actor: PreferenceActor, id: unknown, input: unknown) {
    return this.run(() =>
      this.port.delete(
        actor,
        filterPreferenceId(id),
        deleteFilterPreferenceInput(input),
      ),
    );
  }
}
