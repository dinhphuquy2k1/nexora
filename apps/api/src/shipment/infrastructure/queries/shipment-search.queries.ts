import { Prisma } from "@nexora/database";
import type { ShipmentQuery } from "../../application/shipment-read.port";

export function shipmentSearch(q: ShipmentQuery): Prisma.Sql {
  const search = q.shipmentQ ?? q.q;
  if (!search) return Prisma.empty;
  const pattern = "%" + search.replace(/[\\%_]/g, "\\$&") + "%";
  const shipment = Prisma.sql`
    s.tracking_code ILIKE ${pattern}
    OR EXISTS (
      SELECT 1
      FROM shipment_items i
      WHERE i.shipment_id = s.id
        AND i.name ILIKE ${pattern}
    )
  `;
  if (q.shipmentQ !== undefined) return Prisma.sql`AND (${shipment})`;
  const phone = q.searchPhone
    ? Prisma.sql`OR c.phone_normalized = ${q.searchPhone}`
    : Prisma.empty;
  return Prisma.sql`
    AND (
      ${shipment}
      OR EXISTS (
        SELECT 1
        FROM customers c
        WHERE c.id = s.customer_id
          AND c.owner_user_id = s.owner_user_id
          AND (
            c.name ILIKE ${pattern}
            OR c.code ILIKE ${pattern}
            OR c.phone_normalized ILIKE ${pattern}
            ${phone}
          )
      )
    )
  `;
}

export function shipmentLinkFilter(
  hasCustomer: boolean | undefined,
): Prisma.Sql {
  if (hasCustomer === true) return Prisma.sql`AND s.customer_id IS NOT NULL`;
  if (hasCustomer === false) return Prisma.sql`AND s.customer_id IS NULL`;
  return Prisma.empty;
}

export function shipmentCustomerFilter(
  customerId: string | undefined,
): Prisma.Sql {
  if (!customerId) return Prisma.empty;
  return Prisma.sql`
    AND s.customer_id = ${customerId}::uuid
    AND EXISTS (
      SELECT 1
      FROM customers c
      WHERE c.id = s.customer_id
        AND c.owner_user_id = s.owner_user_id
    )
  `;
}
