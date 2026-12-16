import { FilterPreferenceController } from "./filter-preference/presentation/filter-preference.controller";
import { FilterPreferenceService } from "./filter-preference/application/filter-preference.service";
import { ShipmentController } from "./shipment/presentation/shipment.controller";
import { ShipmentService } from "./shipment/application/shipment.service";
import { SyncController } from "./sync/presentation/sync.controller";
import { SyncService } from "./sync/application/sync-admission.service";
import { CustomerController } from "./customer/presentation/customer.controller";
import { CustomerService } from "./customer/application/customer.service";
import { CarrierLifecycleController } from "./carrier/presentation/carrier-lifecycle.controller";
import { CarrierConnectionLifecycleService } from "./carrier/application/carrier-connection-lifecycle.service";
import { CarrierController } from "./carrier/presentation/carrier.controller";
import { CarrierService } from "./carrier/application/carrier.service";
import { IdentityPort } from "./identity/application/identity.port";
import {
  UserManagementController,
  SetupPasswordController,
} from "./identity/presentation/user-management.controller";
import { UserManagementService } from "./identity/application/user-management.service";
import { AdminGuard } from "./identity/presentation/admin.guard";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Module } from "@nestjs/common";
import { HealthController } from "./health/presentation/health.controller";
import { HealthService } from "./health/application/health.service";
import { AuthController } from "./identity/presentation/auth.controller";
import { MfaService } from "./identity/application/mfa.service";
import { AuthService } from "./identity/application/auth.service";
// Documentation-only module: no listener, database, storage or operational endpoint.
@Module({
  controllers: [
    ShipmentController,
    SyncController,
    CustomerController,
    CarrierController,
    CarrierLifecycleController,
    HealthController,
    AuthController,
    UserManagementController,
    SetupPasswordController,
    FilterPreferenceController,
  ],
  providers: [
    { provide: FilterPreferenceService, useValue: {} },
    { provide: ShipmentService, useValue: {} },
    { provide: SyncService, useValue: {} },
    { provide: CustomerService, useValue: {} },
    { provide: CarrierConnectionLifecycleService, useValue: {} },
    { provide: CarrierService, useValue: {} },
    { provide: IdentityPort, useValue: {} },
    { provide: HealthService, useValue: {} },
    { provide: AuthService, useValue: {} },
    { provide: MfaService, useValue: {} },
    { provide: UserManagementService, useValue: {} },
    { provide: AdminGuard, useValue: {} },
  ],
})
class ContractModule {}
import { configure, document } from "./http";
async function generate() {
  const app = await NestFactory.create(ContractModule, { logger: false });
  configure(app);
  await app.init();
  const dir = resolve(__dirname, "../openapi");
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await writeFile(
    resolve(dir, "openapi.json"),
    JSON.stringify(document(app), null, 2) + "\n",
  );
  await app.close();
}
generate().catch(() => {
  process.exitCode = 1;
});
