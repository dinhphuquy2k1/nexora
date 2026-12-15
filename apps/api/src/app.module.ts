import { FilterPreferencePort } from "./filter-preference/application/filter-preference.port";
import { FilterPreferenceService } from "./filter-preference/application/filter-preference.service";
import { FilterPreferenceAdapter } from "./filter-preference/infrastructure/filter-preference.adapter";
import { FilterPreferenceController } from "./filter-preference/presentation/filter-preference.controller";
import { ShipmentWritePort } from "./shipment/application/shipment-write.port";
import { ShipmentController } from "./shipment/presentation/shipment.controller";
import { ShipmentService } from "./shipment/application/shipment.service";
import { ShipmentReadPort } from "./shipment/application/shipment-read.port";
import { ShipmentAdapter } from "./shipment/infrastructure/shipment.adapter";
import { SyncService } from "./sync/application/sync-admission.service";
import { SyncPort } from "./sync/application/sync.port";
import { SyncRepository } from "./sync/infrastructure/sync-job.repository";
import { UnishipSyncRuntime } from "./sync/infrastructure/uniship-sync.runtime";
import { loadSyncConfig } from "./sync/domain/sync-policy";
import { SyncController } from "./sync/presentation/sync.controller";
import { CustomerController } from "./customer/presentation/customer.controller";
import { CustomerService } from "./customer/application/customer.service";
import { CustomerPort } from "./customer/application/customer.port";
import { CustomerAdapter } from "./customer/infrastructure/customer.adapter";
import { MfaPort } from "./identity/application/mfa.port";
import { MfaService } from "./identity/application/mfa.service";
import { IdentityMfaAdapter } from "./identity/infrastructure/mfa.adapter";
import { AdminBoundaryGuard } from "./identity/presentation/admin-boundary.guard";
import { CarrierLifecycleController } from "./carrier/presentation/carrier-lifecycle.controller";
import { CarrierConnectionLifecycleService } from "./carrier/application/carrier-connection-lifecycle.service";
import { EnvironmentKeyring } from "./common/crypto/environment-keyring";
import { SecretCipher } from "./common/crypto/secret-cipher";
import { CarrierPort } from "./carrier/application/carrier.port";
import { CarrierAdapter } from "./carrier/infrastructure/carrier.adapter";
import { CarrierController } from "./carrier/presentation/carrier.controller";
import { CarrierService } from "./carrier/application/carrier.service";
import {
  UserManagementController,
  SetupPasswordController,
} from "./identity/presentation/user-management.controller";
import { UserManagementPort } from "./identity/application/user-management.port";
import { UserManagementService } from "./identity/application/user-management.service";
import { UserManagementAdapter } from "./identity/infrastructure/user-management.adapter";
import { AdminGuard } from "./identity/presentation/admin.guard";
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { loadConfig } from "./config";
import { HealthController } from "./health/presentation/health.controller";
import { HealthService } from "./health/application/health.service";
import { DatabaseAdapter } from "./health/infrastructure/database.adapter";
import { LocalStorage } from "./storage/infrastructure/local-storage";
import { FilesService } from "./storage/application/file-storage.port";
import { AuthController } from "./identity/presentation/auth.controller";
import { AuthService } from "./identity/application/auth.service";
import { IdentityPort } from "./identity/application/identity.port";
import { IdentityDatabaseAdapter } from "./identity/infrastructure/identity.adapter";
import { SessionGuard } from "./identity/presentation/session.guard";
import { OriginGuard } from "./identity/presentation/origin.guard";

export const CONFIG = "CONFIG";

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
    {
      provide: FilterPreferencePort,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new FilterPreferenceAdapter(c.DATABASE_URL),
    },
    FilterPreferenceService,
    {
      provide: ShipmentReadPort,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new ShipmentAdapter(c.DATABASE_URL),
    },
    { provide: ShipmentWritePort, useExisting: ShipmentReadPort },
    ShipmentService,
    {
      provide: SyncPort,
      inject: [CONFIG, UnishipSyncRuntime],
      useFactory: (
        c: ReturnType<typeof loadConfig>,
        runtime: UnishipSyncRuntime,
      ) =>
        new SyncRepository(
          c.DATABASE_URL,
          loadSyncConfig(process.env),
          runtime.capabilities,
          "exclusive",
          runtime.eligibility,
        ),
    },
    {
      provide: SyncService,
      inject: [SyncPort],
      useFactory: (port: SyncPort) => new SyncService(port),
    },
    {
      provide: CustomerPort,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new CustomerAdapter(c.DATABASE_URL),
    },
    {
      provide: CustomerService,
      inject: [CustomerPort],
      useFactory: (port: CustomerPort) => new CustomerService(port),
    },
    {
      provide: UnishipSyncRuntime,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new UnishipSyncRuntime(c.DATABASE_URL, process.env, "api"),
    },
    {
      provide: CarrierConnectionLifecycleService,
      inject: [UnishipSyncRuntime],
      useFactory: (runtime: UnishipSyncRuntime) => runtime.carrier.lifecycle,
    },
    {
      provide: SecretCipher,
      useFactory: () => new SecretCipher(new EnvironmentKeyring(process.env)),
    },
    {
      provide: CarrierPort,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new CarrierAdapter(c.DATABASE_URL),
    },
    {
      provide: CarrierService,
      inject: [CarrierPort],
      useFactory: (port: CarrierPort) => new CarrierService(port),
    },
    { provide: CONFIG, useFactory: () => loadConfig(process.env) },
    {
      provide: DatabaseAdapter,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new DatabaseAdapter(c.DATABASE_URL),
    },
    {
      provide: LocalStorage,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new LocalStorage(c.STORAGE_ROOT),
    },
    {
      provide: HealthService,
      inject: [DatabaseAdapter, LocalStorage],
      useFactory: (db: DatabaseAdapter, s: LocalStorage) =>
        new HealthService(db, s),
    },
    {
      provide: FilesService,
      inject: [LocalStorage, DatabaseAdapter],
      useFactory: (s: LocalStorage, db: DatabaseAdapter) =>
        new FilesService(s, db),
    },
    {
      provide: IdentityPort,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new IdentityDatabaseAdapter(c.DATABASE_URL),
    },
    {
      provide: AuthService,
      inject: [IdentityPort, MfaPort],
      useFactory: (port: IdentityPort, mfa: MfaPort) =>
        new AuthService(port, Date.now, mfa),
    },
    {
      provide: OriginGuard,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) => new OriginGuard(c),
    },
    {
      provide: UserManagementPort,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new UserManagementAdapter(c.DATABASE_URL),
    },
    {
      provide: UserManagementService,
      inject: [UserManagementPort, AuthService, CONFIG],
      useFactory: (
        port: UserManagementPort,
        auth: AuthService,
        c: ReturnType<typeof loadConfig>,
      ) =>
        new UserManagementService(
          port,
          auth,
          c.trustedOrigins,
          c.deployment.publicOrigin,
        ),
    },
    {
      provide: MfaPort,
      inject: [CONFIG],
      useFactory: (c: ReturnType<typeof loadConfig>) =>
        new IdentityMfaAdapter(
          c.DATABASE_URL,
          new SecretCipher(new EnvironmentKeyring(process.env, "IDENTITY")),
        ),
    },
    {
      provide: MfaService,
      inject: [MfaPort, AuthService],
      useFactory: (port: MfaPort, auth: AuthService) =>
        new MfaService(port, auth),
    },
    AdminGuard,
    AdminBoundaryGuard,
    SessionGuard,
    {
      provide: APP_GUARD,
      useExisting: SessionGuard,
    },
    { provide: APP_GUARD, useExisting: AdminBoundaryGuard },
  ],
  exports: [AuthService, SessionGuard, OriginGuard],
})
export class AppModule {}
