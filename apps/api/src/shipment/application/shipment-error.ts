import { HttpException, HttpStatus } from "@nestjs/common";
import { GENERIC_ERROR_MESSAGE } from "../../common/http/error-messages";
import type { ShipmentError } from "../domain/shipment";
const errors: Record<
  ShipmentError["code"],
  { status: HttpStatus; message: string }
> = {
  VALIDATION_ERROR: {
    status: HttpStatus.BAD_REQUEST,
    message: GENERIC_ERROR_MESSAGE,
  },
  UNAUTHORIZED: {
    status: HttpStatus.UNAUTHORIZED,
    message: GENERIC_ERROR_MESSAGE,
  },
  NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: GENERIC_ERROR_MESSAGE },
  CLAIM_FILTER_UNAVAILABLE: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: GENERIC_ERROR_MESSAGE,
  },
  CUSTOMER_INACTIVE: {
    status: HttpStatus.CONFLICT,
    message: GENERIC_ERROR_MESSAGE,
  },
  CUSTOMER_REASSIGNMENT_CONFIRMATION_REQUIRED: {
    status: HttpStatus.CONFLICT,
    message: GENERIC_ERROR_MESSAGE,
  },
  SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT: {
    status: HttpStatus.CONFLICT,
    message: GENERIC_ERROR_MESSAGE,
  },
};
export function mapShipmentError(error: ShipmentError): HttpException {
  const { status, message } = errors[error.code];
  return new HttpException({ code: error.code, message }, status);
}
