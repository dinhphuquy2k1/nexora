import { Prisma } from "@nexora/database";
import type { ShipmentQuery } from "../../application/shipment-read.port";

export function shipmentSearch(q: ShipmentQuery): Prisma.Sql {
  if (!q.q) return Prisma.empty;
  const pattern = "%" + q.q.replace(/[\\%_]/g, "\\$&") + "%";
  const phone = q.searchPhone
    ? Prisma.sql`OR c.phone_normalized = ${q.searchPhone}`
    : Prisma.empty;
  return Prisma.sql`
    AND (
      s.tracking_code ILIKE ${pattern}
      OR EXISTS (
        SELECT 1
        FROM shipment_items i
        WHERE i.shipment_id = s.id
          AND i.name ILIKE ${pattern}
      )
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
