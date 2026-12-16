// Generated. Do not edit.
export interface paths {
    "/api/shipments/customer-assignment": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["ShipmentController_assignCustomer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/shipments/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["ShipmentController_search"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/shipments/{id}/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["ShipmentController_history"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/shipments/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["ShipmentController_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/carrier-connections/{id}/sync-jobs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["SyncController_jobs"];
        put?: never;
        post: operations["SyncController_admit"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/carrier-connections/{id}/sync-jobs/{jobId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["SyncController_job"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/carrier-connections/{id}/sync-configs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["SyncController_configs"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/carrier-connections/{id}/sync-configs/{type}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["SyncController_configure"];
        trace?: never;
    };
    "/api/customers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["CustomerController_list"];
        put?: never;
        post: operations["CustomerController_create"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/customers/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["CustomerController_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["CustomerController_update"];
        trace?: never;
    };
    "/api/customers/{id}/addresses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["CustomerController_add"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/customers/{id}/addresses/{addressId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["CustomerController_remove"];
        options?: never;
        head?: never;
        patch: operations["CustomerController_updateAddress"];
        trace?: never;
    };
    "/api/customers/{id}/default-address": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["CustomerController_setDefault"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/carriers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["CarrierController_providers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/carrier-connections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["CarrierController_list"];
        put?: never;
        post: operations["CarrierLifecycleController_connect"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/carrier-connections/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["CarrierController_remove"];
        options?: never;
        head?: never;
        patch: operations["CarrierController_rename"];
        trace?: never;
    };
    "/api/carrier-connections/{id}/reconnect": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["CarrierLifecycleController_reconnect"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/health/live": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["HealthController_live"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/health/ready": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["HealthController_ready"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Xác thực danh tính và thiết lập phiên làm việc */
        post: operations["AuthController_login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/mfa/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["AuthController_verifyMfa"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/mfa/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["AuthController_cancelMfa"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Kiểm tra phiên làm việc hiện tại */
        get: operations["AuthController_getSession"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Hủy bỏ phiên làm việc và xóa cookie */
        post: operations["AuthController_logout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/operators": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["UserManagementController_create"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/operators/{id}/setup-link": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["UserManagementController_reissue"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["UserManagementController_list"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/users/{id}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["UserManagementController_status"];
        trace?: never;
    };
    "/api/auth/setup-password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["SetupPasswordController_setup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/filter-preferences": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["FilterPreferenceController_list"];
        put?: never;
        post: operations["FilterPreferenceController_create"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/filter-preferences/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["FilterPreferenceController_get"];
        put: operations["FilterPreferenceController_replace"];
        post?: never;
        delete: operations["FilterPreferenceController_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        ApiErrorDto: {
            code: string;
            message: string;
            requestId: string;
        };
        ShipmentAssignmentItemDto: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            expectedCustomerId: string | null;
        };
        ShipmentCustomerAssignmentDto: {
            /** Format: uuid */
            customerId: string;
            shipments: components["schemas"]["ShipmentAssignmentItemDto"][];
            confirmReassignment: boolean;
        };
        ShipmentCustomerSummaryDto: {
            /** Format: uuid */
            id: string;
            code: string;
            name: string;
            /** @enum {string} */
            status: "ACTIVE" | "INACTIVE";
        };
        ShipmentAssignmentOutcomeDto: {
            /** Format: uuid */
            shipmentId: string;
            /** @enum {string} */
            action: "ASSIGNED" | "REASSIGNED" | "UNCHANGED";
        };
        ShipmentCustomerAssignmentResultDto: {
            requestedCount: number;
            assignedCount: number;
            reassignedCount: number;
            unchangedCount: number;
            updatedCount: number;
            customer: components["schemas"]["ShipmentCustomerSummaryDto"];
            results: components["schemas"]["ShipmentAssignmentOutcomeDto"][];
        };
        /** @description Strict JSON object. The server rejects unknown properties. Page and pageSize are optional on the wire and default to 1 and 20. */
        ShipmentSearchDto: {
            /** @default 1 */
            page: number;
            /** @default 20 */
            pageSize: number;
            /** @description At most 256 UTF-16 code units. */
            q?: string;
            /** @enum {string} */
            stage?: "TO_ORIGIN_WAREHOUSE" | "AT_ORIGIN_WAREHOUSE" | "TO_DEST_WAREHOUSE" | "AT_DEST_WAREHOUSE" | "DELIVERED" | "UNKNOWN";
            /** @enum {string} */
            quickFilter?: "linked" | "unlinked";
            /**
             * Format: uuid
             * @description Exact same-owner Customer scope
             */
            customerId?: string;
            /** @description Literal tracking/item search requiring customerId and exclusive with q. At most 256 UTF-16 code units. */
            shipmentQ?: string;
            /**
             * @description Returns CLAIM_FILTER_UNAVAILABLE
             * @enum {string}
             */
            claim?: "open";
            /** @description At most 24 raw conditions and 300 raw operands across filters. Range endpoints, freight currency and freight unit each count as operands. */
            filters?: ({
                /** @enum {string} */
                field: "trackingCode" | "productName";
                /** @enum {string} */
                operator: "contains" | "notContains" | "eq" | "neq" | "startsWith" | "endsWith";
                /** @description Filter text uses at most 200 UTF-16 code units. */
                value: string;
            } | {
                /** @enum {string} */
                field: "trackingCode";
                /** @enum {string} */
                operator: "in" | "notIn";
                /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                value: string[];
            } | {
                /** @enum {string} */
                field: "productName";
                /** @enum {string} */
                operator: "isPresent";
            } | {
                /** @enum {string} */
                field: "logisticsStage";
                /** @enum {string} */
                operator: "in" | "notIn";
                /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                value: ("TO_ORIGIN_WAREHOUSE" | "AT_ORIGIN_WAREHOUSE" | "TO_DEST_WAREHOUSE" | "AT_DEST_WAREHOUSE" | "DELIVERED" | "UNKNOWN")[];
            } | {
                /** @enum {string} */
                field: "customerId";
                /** @enum {string} */
                operator: "in" | "notIn";
                /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                value: string[];
            } | {
                /** @enum {string} */
                field: "hasCustomer";
                /** @enum {string} */
                operator: "eq";
                value: boolean;
            } | {
                /** @enum {string} */
                field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                /** @enum {string} */
                operator: "eq" | "neq" | "before" | "after" | "from" | "until";
                /** Format: date */
                value: string;
            } | {
                /** @enum {string} */
                field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                /** @enum {string} */
                operator: "between";
                value: string[];
            } | {
                /** @enum {string} */
                field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt" | "weightKg" | "freightUnitPrice";
                /** @enum {string} */
                operator: "isPresent" | "isMissing";
            } | {
                /** @enum {string} */
                field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                /** @enum {string} */
                operator: "preset";
                /** @enum {string} */
                value: "today" | "yesterday" | "last7Days" | "last30Days" | "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth";
            } | {
                /** @enum {string} */
                field: "weightKg";
                /** @enum {string} */
                operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte";
                /** @description Non-negative decimal string. Up to 7 integer and 3 fractional digits. Negative zero normalizes to zero. */
                value: string;
            } | {
                /** @enum {string} */
                field: "weightKg";
                /** @enum {string} */
                operator: "between";
                value: string[];
            } | {
                /** @enum {string} */
                field: "freightUnitPrice";
                /** @enum {string} */
                operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte";
                value: {
                    /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                    amount: string;
                    currency: string;
                    /** @enum {string} */
                    unit: "kg";
                };
            } | {
                /** @enum {string} */
                field: "freightUnitPrice";
                /** @enum {string} */
                operator: "between";
                value: {
                    /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                    min: string;
                    /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                    max: string;
                    currency: string;
                    /** @enum {string} */
                    unit: "kg";
                };
            })[];
        };
        ShipmentFreightUnitPriceDto: {
            /** @description Exact reported freight price; not payable charge or computed total */
            amount: string;
            currency: string;
            /** @enum {string} */
            unit: "kg";
        };
        ShipmentAmountSummaryDto: {
            /** @enum {string} */
            state: "NONE" | "SINGLE" | "MULTIPLE";
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            amount: string | null;
            currency: string | null;
        };
        ShipmentChargeSummaryDto: {
            unitPrice: components["schemas"]["ShipmentAmountSummaryDto"];
            domesticShipping: components["schemas"]["ShipmentAmountSummaryDto"];
            insurance: components["schemas"]["ShipmentAmountSummaryDto"];
            counting: components["schemas"]["ShipmentAmountSummaryDto"];
            woodPacking: components["schemas"]["ShipmentAmountSummaryDto"];
            bubbleWrap: components["schemas"]["ShipmentAmountSummaryDto"];
            /**
             * @deprecated
             * @description Legacy fee-presence indicator only; serviceSummary is authoritative for service state.
             */
            hasInsurance: boolean;
            /**
             * @deprecated
             * @description Legacy fee-presence indicator only; serviceSummary is authoritative for service state.
             */
            hasCounting: boolean;
            /**
             * @deprecated
             * @description Legacy fee-presence indicator only; serviceSummary is authoritative for service state.
             */
            hasWoodPacking: boolean;
            /**
             * @deprecated
             * @description Legacy fee-presence indicator only; serviceSummary is authoritative for service state.
             */
            hasBubbleWrap: boolean;
        };
        ShipmentServiceSummaryDto: {
            /** @description Known enabled/disabled; null means unknown. Independent of fee lines. */
            insurance: boolean | null;
            counting: boolean | null;
            fragileGoods: boolean | null;
            foam: boolean | null;
        };
        ShipmentMilestoneSummaryDto: {
            /** Format: date-time */
            originReceivedAt: string | null;
            /** Format: date-time */
            originDispatchedAt: string | null;
            /** Format: date-time */
            destReceivedAt: string | null;
            /** Format: date-time */
            destDispatchedAt: string | null;
            destWarehouse: string | null;
        };
        ShipmentItemSummaryDto: {
            firstName: string | null;
            lineCount: number;
        };
        ShipmentSummaryDto: {
            actualPackageCount: number | null;
            destinationWarehouse: string | null;
            freightUnitPrice: components["schemas"]["ShipmentFreightUnitPriceDto"] | null;
            originWarehouse: string | null;
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            weightKg: string | null;
            packageCount: number | null;
            itemCount: number | null;
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            declaredValue: string | null;
            declaredCurrency: string | null;
            chargeSummary: components["schemas"]["ShipmentChargeSummaryDto"];
            serviceSummary: components["schemas"]["ShipmentServiceSummaryDto"];
            milestoneSummary: components["schemas"]["ShipmentMilestoneSummaryDto"];
            itemSummary: components["schemas"]["ShipmentItemSummaryDto"];
            /** Format: uuid */
            id: string;
            code: string;
            trackingCode: string;
            /** @enum {string} */
            shipmentKind: "RETAIL_PARCEL";
            provider: string | null;
            /** @enum {string} */
            logisticsStage: "TO_ORIGIN_WAREHOUSE" | "AT_ORIGIN_WAREHOUSE" | "TO_DEST_WAREHOUSE" | "AT_DEST_WAREHOUSE" | "DELIVERED" | "UNKNOWN";
            providerStatus: string | null;
            providerClaimStatus: string | null;
            /** Format: uuid */
            customerId: string | null;
            customer: components["schemas"]["ShipmentCustomerSummaryDto"] | null;
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            totalAmount: string | null;
            totalCurrency: string | null;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        ShipmentPaginationDto: {
            page: number;
            pageSize: number;
            total: number;
            totalPages: number;
        };
        ShipmentStageCountsDto: {
            TO_ORIGIN_WAREHOUSE: number;
            AT_ORIGIN_WAREHOUSE: number;
            TO_DEST_WAREHOUSE: number;
            AT_DEST_WAREHOUSE: number;
            DELIVERED: number;
            UNKNOWN: number;
        };
        ShipmentStatsDto: {
            total: number;
            byStage: components["schemas"]["ShipmentStageCountsDto"];
            /** @enum {integer|null} */
            claims: null;
        };
        ShipmentPageDto: {
            shipments: components["schemas"]["ShipmentSummaryDto"][];
            pagination: components["schemas"]["ShipmentPaginationDto"];
            stats: components["schemas"]["ShipmentStatsDto"];
            /** @enum {boolean} */
            claimFilterAvailable: false;
        };
        ShipmentHistoryDto: {
            /** Format: uuid */
            id: string;
            sourceVersion: number;
            processorVersion: number;
            /** @enum {string|null} */
            fromStage: "TO_ORIGIN_WAREHOUSE" | "AT_ORIGIN_WAREHOUSE" | "TO_DEST_WAREHOUSE" | "AT_DEST_WAREHOUSE" | "DELIVERED" | "UNKNOWN" | null;
            /** @enum {string} */
            toStage: "TO_ORIGIN_WAREHOUSE" | "AT_ORIGIN_WAREHOUSE" | "TO_DEST_WAREHOUSE" | "AT_DEST_WAREHOUSE" | "DELIVERED" | "UNKNOWN";
            providerStatus: string | null;
            /** Format: date-time */
            providerChangedAt: string | null;
            /** Format: date-time */
            observedAt: string;
        };
        ShipmentHistoryPageDto: {
            history: components["schemas"]["ShipmentHistoryDto"][];
            pagination: components["schemas"]["ShipmentPaginationDto"];
        };
        ShipmentServiceDto: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            serviceCode: "INSURANCE" | "COUNTING" | "FRAGILE_GOODS" | "FOAM";
            enabled: boolean;
        };
        ShipmentMilestoneDto: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            milestoneCode: "ORIGIN_RECEIVED" | "ORIGIN_DISPATCHED" | "DEST_RECEIVED" | "DEST_DISPATCHED";
            /** Format: date-time */
            occurredAt: string;
            locationName: string | null;
            providerLabel: string | null;
        };
        ShipmentItemDto: {
            /** Format: uuid */
            id: string;
            lineNo: number;
            name: string;
            quantity: number | null;
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            unitValue: string | null;
            currency: string | null;
        };
        ShipmentChargeDto: {
            /** Format: uuid */
            id: string;
            lineNo: number;
            /** @enum {string} */
            chargeCode: "WEIGHT_FREIGHT" | "UNIT_PRICE" | "DOMESTIC_SHIPPING" | "INSURANCE" | "COUNTING" | "WOOD_PACKING" | "BUBBLE_WRAP" | "OTHER";
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            amount: string;
            currency: string;
            providerLabel: string | null;
        };
        ShipmentDetailDto: {
            actualPackageCount: number | null;
            destinationWarehouse: string | null;
            freightUnitPrice: components["schemas"]["ShipmentFreightUnitPriceDto"] | null;
            originWarehouse: string | null;
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            weightKg: string | null;
            packageCount: number | null;
            itemCount: number | null;
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            declaredValue: string | null;
            declaredCurrency: string | null;
            chargeSummary: components["schemas"]["ShipmentChargeSummaryDto"];
            serviceSummary: components["schemas"]["ShipmentServiceSummaryDto"];
            milestoneSummary: components["schemas"]["ShipmentMilestoneSummaryDto"];
            itemSummary: components["schemas"]["ShipmentItemSummaryDto"];
            /** Format: uuid */
            id: string;
            code: string;
            trackingCode: string;
            /** @enum {string} */
            shipmentKind: "RETAIL_PARCEL";
            provider: string | null;
            /** @enum {string} */
            logisticsStage: "TO_ORIGIN_WAREHOUSE" | "AT_ORIGIN_WAREHOUSE" | "TO_DEST_WAREHOUSE" | "AT_DEST_WAREHOUSE" | "DELIVERED" | "UNKNOWN";
            providerStatus: string | null;
            providerClaimStatus: string | null;
            /** Format: uuid */
            customerId: string | null;
            customer: components["schemas"]["ShipmentCustomerSummaryDto"] | null;
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            totalAmount: string | null;
            totalCurrency: string | null;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** @description Exact provider-reported payment amount in totalCurrency; never computed */
            providerPaidAmount: string | null;
            providerRemainingAmount: string | null;
            /** Format: date-time */
            providerPaidAt: string | null;
            originWarehouseProviderId: string | null;
            /** Format: date-time */
            providerCreatedAt: string | null;
            lastMileMethod: string | null;
            services: components["schemas"]["ShipmentServiceDto"][];
            milestones: components["schemas"]["ShipmentMilestoneDto"][];
            items: components["schemas"]["ShipmentItemDto"][];
            serviceLevel: string | null;
            /** @description Exact decimal string; no monetary arithmetic or rounding */
            exchangeRate: string | null;
            /** Format: date-time */
            exchangeRateAt: string | null;
            /** Format: date-time */
            providerUpdatedAt: string | null;
            /** Format: date-time */
            lastSyncedAt: string | null;
            /** Format: uuid */
            assigneeUserId: string | null;
            internalNote: string | null;
            charges: components["schemas"]["ShipmentChargeDto"][];
        };
        ShipmentResponseDto: {
            shipment: components["schemas"]["ShipmentDetailDto"];
        };
        CreateSyncJobDto: {
            /** @enum {string} */
            syncType: "SHIPMENT" | "CUSTOMER";
        };
        SyncJobDto: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            syncType: "SHIPMENT" | "CUSTOMER";
            /** @enum {string} */
            triggerSource: "MANUAL" | "AUTO";
            /** @enum {string} */
            status: "QUEUED" | "RUNNING" | "WAITING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
            /** @enum {string} */
            phase: "FETCHING" | "APPLYING";
            fetchedCount: number;
            newCount: number;
            changedCount: number;
            unchangedCount: number;
            appliedCount: number;
            rejectedCount: number;
            needsReviewCount: number;
            /** Format: date-time */
            startedAt: string | null;
            /** Format: date-time */
            finishedAt: string | null;
            /** Format: date-time */
            createdAt: string;
            errorCode: string | null;
        };
        SyncJobResponseDto: {
            job: components["schemas"]["SyncJobDto"];
        };
        SyncJobSummaryDto: {
            total: number;
            completed: number;
            running: number;
            failed: number;
        };
        SyncJobsResponseDto: {
            summary: components["schemas"]["SyncJobSummaryDto"];
            types: ("SHIPMENT" | "CUSTOMER")[];
            jobs: components["schemas"]["SyncJobDto"][];
            total: number;
            page: number;
            pageSize: number;
        };
        SyncIssueDto: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            sourceId: string;
            sourceVersion: number;
            processorVersion: number;
            /** @enum {string} */
            outcome: "NEEDS_REVIEW" | "REJECTED_SOURCE" | "RETRYABLE_ERROR";
            errorCode: string | null;
        };
        SyncJobDetailResponseDto: {
            job: components["schemas"]["SyncJobDto"];
            issues: components["schemas"]["SyncIssueDto"][];
            issueTotal: number;
        };
        SyncConfigDto: {
            latestJob: components["schemas"]["SyncJobDto"] | null;
            /** @enum {string} */
            syncType: "SHIPMENT" | "CUSTOMER";
            enabled: boolean;
            available: boolean;
            /** @enum {integer} */
            intervalMinutes: 15 | 30 | 60 | 120 | 240;
            /** Format: date-time */
            nextRunAt: string | null;
            /** Format: date-time */
            lastSuccessAt: string | null;
            /** Format: date-time */
            lastCompletedAt: string | null;
        };
        SyncConfigsResponseDto: {
            configs: components["schemas"]["SyncConfigDto"][];
        };
        PatchSyncConfigDto: {
            enabled: boolean;
            /** @enum {integer} */
            intervalMinutes: 15 | 30 | 60 | 120 | 240;
        };
        SyncConfigResponseDto: {
            config: components["schemas"]["SyncConfigDto"];
        };
        CustomerStatsDto: {
            total: number;
            active: number;
            inactive: number;
        };
        CustomerSummaryDto: {
            /** Format: uuid */
            id: string;
            /** @example KH000001 */
            code: string;
            name: string;
            /** @example +84912345678 */
            phone: string;
            email: string | null;
            note: string | null;
            /** @enum {string} */
            status: "ACTIVE" | "INACTIVE";
            /** @description Vietnamese display label derived from status */
            statusLabel: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        CustomerPaginationDto: {
            page: number;
            pageSize: number;
            total: number;
            totalPages: number;
        };
        CustomersResponseDto: {
            stats: components["schemas"]["CustomerStatsDto"];
            customers: components["schemas"]["CustomerSummaryDto"][];
            pagination: components["schemas"]["CustomerPaginationDto"];
        };
        AddressInputDto: {
            label?: string | null;
            /** @description Defaults to current customer name on create */
            recipientName?: string;
            /** @description Validated phone; defaults to customer phone on create */
            recipientPhone?: string;
            /**
             * @description ISO3166-1 alpha-2
             * @default VN
             */
            countryCode: string;
            addressText: string;
        };
        CreateCustomerDto: {
            name: string;
            /** @description Valid national VN or international phone; stored E.164 */
            phone: string;
            /** Format: email */
            email?: string | null;
            note?: string | null;
            address: components["schemas"]["AddressInputDto"];
        };
        CustomerAddressDto: {
            /** Format: uuid */
            id: string;
            label: string | null;
            recipientName: string;
            recipientPhone: string;
            countryCode: string;
            addressText: string;
            isDefault: boolean;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        CustomerDetailDto: {
            /** Format: uuid */
            id: string;
            /** @example KH000001 */
            code: string;
            name: string;
            /** @example +84912345678 */
            phone: string;
            email: string | null;
            note: string | null;
            /** @enum {string} */
            status: "ACTIVE" | "INACTIVE";
            /** @description Vietnamese display label derived from status */
            statusLabel: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            addresses: components["schemas"]["CustomerAddressDto"][];
        };
        CustomerResponseDto: {
            customer: components["schemas"]["CustomerDetailDto"];
        };
        CustomerValidationIssueDto: {
            /** @enum {string} */
            field: "name" | "phone" | "email" | "note" | "address.label" | "address.recipientName" | "address.recipientPhone" | "address.countryCode" | "address.addressText";
            /** @enum {string} */
            code: "REQUIRED" | "TOO_LONG" | "INVALID_VALUE" | "INVALID_EMAIL" | "INVALID_PHONE" | "INVALID_COUNTRY_CODE";
        };
        CustomerCreateValidationErrorDto: {
            code: string;
            message: string;
            requestId: string;
            /** @description Allowlisted validation issues for recognized Create Customer fields */
            issues?: components["schemas"]["CustomerValidationIssueDto"][];
        };
        PatchCustomerDto: {
            name?: string;
            /** @description Valid national VN or international phone; stored E.164 */
            phone?: string;
            /** Format: email */
            email?: string | null;
            note?: string | null;
            /** @enum {string} */
            status?: "ACTIVE" | "INACTIVE";
        };
        AddressResponseDto: {
            address: components["schemas"]["CustomerAddressDto"];
        };
        AddressPatchDto: {
            label?: string | null;
            /** @description Defaults to current customer name on create */
            recipientName?: string;
            /** @description Validated phone; defaults to customer phone on create */
            recipientPhone?: string;
            /**
             * @description ISO3166-1 alpha-2
             * @default VN
             */
            countryCode: string;
            addressText?: string;
        };
        AddressDeletedDto: {
            /** @enum {boolean} */
            success: true;
        };
        DefaultAddressDto: {
            /** Format: uuid */
            addressId: string;
        };
        CarrierProviderSummaryDto: {
            /** @enum {string} */
            provider: "uniship";
            displayName: string;
        };
        CarriersDto: {
            carriers: components["schemas"]["CarrierProviderSummaryDto"][];
        };
        CarrierConnectionDto: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            provider: "uniship";
            externalAccountId: string;
            loginIdentifier: string | null;
            displayName: string;
            /** @enum {string} */
            status: "CONNECTED" | "REAUTH_REQUIRED" | "ERROR";
            /** Format: date-time */
            lastVerifiedAt: string | null;
            /** Format: date-time */
            createdAt: string;
        };
        ConnectionsDto: {
            connections: components["schemas"]["CarrierConnectionDto"][];
        };
        RenameConnectionDto: {
            displayName: string;
        };
        ConnectionDto: {
            connection: components["schemas"]["CarrierConnectionDto"];
        };
        ConnectionDeletedDto: {
            /** @enum {boolean} */
            success: true;
        };
        ConnectCarrierDto: {
            /** @enum {string} */
            provider: "uniship";
            /** @description Required nonblank username for Uniship. Future providers without username/email will use their own request schema. */
            loginIdentifier: string;
            password: string;
            displayName: string;
        };
        ReconnectCarrierDto: {
            password: string;
        };
        LiveDto: {
            /** @enum {string} */
            status: "ok";
        };
        ChecksDto: {
            database: boolean;
            storage: boolean;
        };
        ReadyDto: {
            /** @enum {string} */
            status: "ok" | "unavailable";
            checks: components["schemas"]["ChecksDto"];
        };
        ReadyErrorDto: {
            /** @enum {string} */
            status: "ok" | "unavailable";
            checks: components["schemas"]["ChecksDto"];
            code: string;
            message: string;
            requestId: string;
        };
        UserDto: {
            /** @description Mã định danh người dùng */
            id: string;
            /** @description Tên đăng nhập */
            username: string;
        };
        LoginResponseDto: {
            user: components["schemas"]["UserDto"];
        };
        MfaRequiredResponseDto: {
            /**
             * @description Password accepted; pending MFA only, no authenticated session
             * @enum {boolean}
             */
            mfaRequired: true;
        };
        LoginRequestDto: {
            /**
             * @description Tên đăng nhập
             * @example admin
             */
            username: string;
            /**
             * @description Mật khẩu
             * @example secret123
             */
            password: string;
        };
        MfaVerifyRequestDto: {
            /** @enum {string} */
            type: "totp" | "recovery";
            /** @description Six ASCII TOTP digits or four groups of eight recovery-code hex characters */
            code: string;
        };
        MfaVerifyResponseDto: {
            user: components["schemas"]["UserDto"];
        };
        LogoutResponseDto: {
            /**
             * @description Kết quả đăng xuất
             * @example true
             */
            success: boolean;
        };
        SessionResponseDto: {
            /**
             * @description Trạng thái xác thực
             * @example true
             */
            authenticated: boolean;
            user: components["schemas"]["UserDto"];
        };
        CreateOperatorDto: {
            /** @example operator_one */
            username: string;
        };
        OperatorCreatedDto: {
            setupUrl: string;
            /** Format: date-time */
            expiresAt: string;
            user: components["schemas"]["UserDto"];
        };
        SetupLinkDto: {
            setupUrl: string;
            /** Format: date-time */
            expiresAt: string;
        };
        ManagedUserDto: {
            /** @description Mã định danh người dùng */
            id: string;
            /** @description Tên đăng nhập */
            username: string;
            /** @enum {string} */
            role: "ADMIN" | "OPERATOR";
            /** @enum {string} */
            status: "ACTIVE" | "DISABLED";
            hasPassword: boolean;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        UserListDto: {
            users: components["schemas"]["ManagedUserDto"][];
        };
        StatusRequestDto: {
            /** @enum {string} */
            status: "ACTIVE" | "DISABLED";
        };
        ManagedUserResponseDto: {
            user: components["schemas"]["ManagedUserDto"];
        };
        SetupPasswordDto: {
            /** @description Single-use fragment token */
            token: string;
            password: string;
        };
        SetupSuccessDto: {
            success: boolean;
        };
        /** @description Strict request. Unknown properties are rejected. */
        CreateFilterPreferenceDto: {
            /** @enum {string} */
            feature: "retail";
            /** @description Trimmed nonblank name. Duplicate names are allowed. */
            name: string;
            /** @description Shipment Search wire criteria. All fields are optional and date presets are stored as codes. */
            configuration: {
                /** @description Up to 256 UTF-16 code units. */
                q?: string;
                /** @enum {string} */
                quickFilter?: "linked" | "unlinked";
                /** @description At most 24 raw conditions and 300 raw operands across filters. Range endpoints, freight currency and freight unit each count as operands. */
                filters?: ({
                    /** @enum {string} */
                    field: "trackingCode" | "productName";
                    /** @enum {string} */
                    operator: "contains" | "notContains" | "eq" | "neq" | "startsWith" | "endsWith";
                    /** @description Filter text uses at most 200 UTF-16 code units. */
                    value: string;
                } | {
                    /** @enum {string} */
                    field: "trackingCode";
                    /** @enum {string} */
                    operator: "in" | "notIn";
                    /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "productName";
                    /** @enum {string} */
                    operator: "isPresent";
                } | {
                    /** @enum {string} */
                    field: "logisticsStage";
                    /** @enum {string} */
                    operator: "in" | "notIn";
                    /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                    value: ("TO_ORIGIN_WAREHOUSE" | "AT_ORIGIN_WAREHOUSE" | "TO_DEST_WAREHOUSE" | "AT_DEST_WAREHOUSE" | "DELIVERED" | "UNKNOWN")[];
                } | {
                    /** @enum {string} */
                    field: "customerId";
                    /** @enum {string} */
                    operator: "in" | "notIn";
                    /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "hasCustomer";
                    /** @enum {string} */
                    operator: "eq";
                    value: boolean;
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                    /** @enum {string} */
                    operator: "eq" | "neq" | "before" | "after" | "from" | "until";
                    /** Format: date */
                    value: string;
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                    /** @enum {string} */
                    operator: "between";
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt" | "weightKg" | "freightUnitPrice";
                    /** @enum {string} */
                    operator: "isPresent" | "isMissing";
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                    /** @enum {string} */
                    operator: "preset";
                    /** @enum {string} */
                    value: "today" | "yesterday" | "last7Days" | "last30Days" | "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth";
                } | {
                    /** @enum {string} */
                    field: "weightKg";
                    /** @enum {string} */
                    operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte";
                    /** @description Non-negative decimal string. Up to 7 integer and 3 fractional digits. Negative zero normalizes to zero. */
                    value: string;
                } | {
                    /** @enum {string} */
                    field: "weightKg";
                    /** @enum {string} */
                    operator: "between";
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "freightUnitPrice";
                    /** @enum {string} */
                    operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte";
                    value: {
                        /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                        amount: string;
                        currency: string;
                        /** @enum {string} */
                        unit: "kg";
                    };
                } | {
                    /** @enum {string} */
                    field: "freightUnitPrice";
                    /** @enum {string} */
                    operator: "between";
                    value: {
                        /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                        min: string;
                        /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                        max: string;
                        currency: string;
                        /** @enum {string} */
                        unit: "kg";
                    };
                })[];
            };
        };
        FilterPreferenceDto: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            feature: "retail";
            /** @description Trimmed nonblank name. Duplicate names are allowed. */
            name: string;
            /** @enum {integer} */
            schemaVersion: 1;
            /** @description Shipment Search wire criteria. All fields are optional and date presets are stored as codes. */
            configuration: {
                /** @description Up to 256 UTF-16 code units. */
                q?: string;
                /** @enum {string} */
                quickFilter?: "linked" | "unlinked";
                /** @description At most 24 raw conditions and 300 raw operands across filters. Range endpoints, freight currency and freight unit each count as operands. */
                filters?: ({
                    /** @enum {string} */
                    field: "trackingCode" | "productName";
                    /** @enum {string} */
                    operator: "contains" | "notContains" | "eq" | "neq" | "startsWith" | "endsWith";
                    /** @description Filter text uses at most 200 UTF-16 code units. */
                    value: string;
                } | {
                    /** @enum {string} */
                    field: "trackingCode";
                    /** @enum {string} */
                    operator: "in" | "notIn";
                    /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "productName";
                    /** @enum {string} */
                    operator: "isPresent";
                } | {
                    /** @enum {string} */
                    field: "logisticsStage";
                    /** @enum {string} */
                    operator: "in" | "notIn";
                    /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                    value: ("TO_ORIGIN_WAREHOUSE" | "AT_ORIGIN_WAREHOUSE" | "TO_DEST_WAREHOUSE" | "AT_DEST_WAREHOUSE" | "DELIVERED" | "UNKNOWN")[];
                } | {
                    /** @enum {string} */
                    field: "customerId";
                    /** @enum {string} */
                    operator: "in" | "notIn";
                    /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "hasCustomer";
                    /** @enum {string} */
                    operator: "eq";
                    value: boolean;
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                    /** @enum {string} */
                    operator: "eq" | "neq" | "before" | "after" | "from" | "until";
                    /** Format: date */
                    value: string;
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                    /** @enum {string} */
                    operator: "between";
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt" | "weightKg" | "freightUnitPrice";
                    /** @enum {string} */
                    operator: "isPresent" | "isMissing";
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                    /** @enum {string} */
                    operator: "preset";
                    /** @enum {string} */
                    value: "today" | "yesterday" | "last7Days" | "last30Days" | "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth";
                } | {
                    /** @enum {string} */
                    field: "weightKg";
                    /** @enum {string} */
                    operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte";
                    /** @description Non-negative decimal string. Up to 7 integer and 3 fractional digits. Negative zero normalizes to zero. */
                    value: string;
                } | {
                    /** @enum {string} */
                    field: "weightKg";
                    /** @enum {string} */
                    operator: "between";
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "freightUnitPrice";
                    /** @enum {string} */
                    operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte";
                    value: {
                        /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                        amount: string;
                        currency: string;
                        /** @enum {string} */
                        unit: "kg";
                    };
                } | {
                    /** @enum {string} */
                    field: "freightUnitPrice";
                    /** @enum {string} */
                    operator: "between";
                    value: {
                        /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                        min: string;
                        /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                        max: string;
                        currency: string;
                        /** @enum {string} */
                        unit: "kg";
                    };
                })[];
            };
            revision: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        FilterPreferenceResponseDto: {
            preference: components["schemas"]["FilterPreferenceDto"];
        };
        FilterPreferencePageDto: {
            preferences: components["schemas"]["FilterPreferenceDto"][];
            pagination: components["schemas"]["ShipmentPaginationDto"];
        };
        /** @description Full replacement. Unknown properties are rejected. */
        ReplaceFilterPreferenceDto: {
            expectedRevision: number;
            /** @description Trimmed nonblank name. Duplicate names are allowed. */
            name: string;
            /** @description Shipment Search wire criteria. All fields are optional and date presets are stored as codes. */
            configuration: {
                /** @description Up to 256 UTF-16 code units. */
                q?: string;
                /** @enum {string} */
                quickFilter?: "linked" | "unlinked";
                /** @description At most 24 raw conditions and 300 raw operands across filters. Range endpoints, freight currency and freight unit each count as operands. */
                filters?: ({
                    /** @enum {string} */
                    field: "trackingCode" | "productName";
                    /** @enum {string} */
                    operator: "contains" | "notContains" | "eq" | "neq" | "startsWith" | "endsWith";
                    /** @description Filter text uses at most 200 UTF-16 code units. */
                    value: string;
                } | {
                    /** @enum {string} */
                    field: "trackingCode";
                    /** @enum {string} */
                    operator: "in" | "notIn";
                    /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "productName";
                    /** @enum {string} */
                    operator: "isPresent";
                } | {
                    /** @enum {string} */
                    field: "logisticsStage";
                    /** @enum {string} */
                    operator: "in" | "notIn";
                    /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                    value: ("TO_ORIGIN_WAREHOUSE" | "AT_ORIGIN_WAREHOUSE" | "TO_DEST_WAREHOUSE" | "AT_DEST_WAREHOUSE" | "DELIVERED" | "UNKNOWN")[];
                } | {
                    /** @enum {string} */
                    field: "customerId";
                    /** @enum {string} */
                    operator: "in" | "notIn";
                    /** @description At most 100 distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit. */
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "hasCustomer";
                    /** @enum {string} */
                    operator: "eq";
                    value: boolean;
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                    /** @enum {string} */
                    operator: "eq" | "neq" | "before" | "after" | "from" | "until";
                    /** Format: date */
                    value: string;
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                    /** @enum {string} */
                    operator: "between";
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt" | "weightKg" | "freightUnitPrice";
                    /** @enum {string} */
                    operator: "isPresent" | "isMissing";
                } | {
                    /** @enum {string} */
                    field: "originReceivedAt" | "originDispatchedAt" | "destReceivedAt" | "destDispatchedAt" | "providerCreatedAt" | "lastSyncedAt";
                    /** @enum {string} */
                    operator: "preset";
                    /** @enum {string} */
                    value: "today" | "yesterday" | "last7Days" | "last30Days" | "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth";
                } | {
                    /** @enum {string} */
                    field: "weightKg";
                    /** @enum {string} */
                    operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte";
                    /** @description Non-negative decimal string. Up to 7 integer and 3 fractional digits. Negative zero normalizes to zero. */
                    value: string;
                } | {
                    /** @enum {string} */
                    field: "weightKg";
                    /** @enum {string} */
                    operator: "between";
                    value: string[];
                } | {
                    /** @enum {string} */
                    field: "freightUnitPrice";
                    /** @enum {string} */
                    operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte";
                    value: {
                        /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                        amount: string;
                        currency: string;
                        /** @enum {string} */
                        unit: "kg";
                    };
                } | {
                    /** @enum {string} */
                    field: "freightUnitPrice";
                    /** @enum {string} */
                    operator: "between";
                    value: {
                        /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                        min: string;
                        /** @description Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero. */
                        max: string;
                        currency: string;
                        /** @enum {string} */
                        unit: "kg";
                    };
                })[];
            };
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    ShipmentController_assignCustomer: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ShipmentCustomerAssignmentDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShipmentCustomerAssignmentResultDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            /** @description Inactive Customer, stale assignment, or unconfirmed reassignment */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    ShipmentController_search: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ShipmentSearchDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShipmentPageDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    ShipmentController_history: {
        parameters: {
            query?: {
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShipmentHistoryPageDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    ShipmentController_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShipmentResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    SyncController_jobs: {
        parameters: {
            query?: {
                pageSize?: number;
                page?: number;
                until?: string;
                from?: string;
                /** @description Comma-separated job status codes */
                status?: string;
                syncType?: "SHIPMENT" | "CUSTOMER";
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SyncJobsResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    SyncController_admit: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateSyncJobDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SyncJobResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    SyncController_job: {
        parameters: {
            query?: {
                pageSize?: number;
                page?: number;
            };
            header?: never;
            path: {
                id: string;
                jobId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SyncJobDetailResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    SyncController_configs: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SyncConfigsResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    SyncController_configure: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                type: "SHIPMENT" | "CUSTOMER";
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PatchSyncConfigDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SyncConfigResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CustomerController_list: {
        parameters: {
            query?: {
                page?: number;
                pageSize?: number;
                q?: string;
                status?: "ACTIVE" | "INACTIVE";
                /** @description Exact match after phone normalization */
                phone?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CustomersResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CustomerController_create: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateCustomerDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CustomerResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CustomerCreateValidationErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            /** @description CUSTOMER_PHONE_EXISTS */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CustomerController_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CustomerResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CustomerController_update: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PatchCustomerDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CustomerResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            /** @description CUSTOMER_PHONE_EXISTS */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CustomerController_add: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddressInputDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddressResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CustomerController_remove: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                addressId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddressDeletedDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            /** @description LAST_CUSTOMER_ADDRESS before DEFAULT_ADDRESS_REASSIGN_REQUIRED; reassign default before deletion */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CustomerController_updateAddress: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                addressId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddressPatchDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddressResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CustomerController_setDefault: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DefaultAddressDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddressResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CarrierController_providers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CarriersDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CarrierController_list: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectionsDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CarrierLifecycleController_connect: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConnectCarrierDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectionDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CarrierController_remove: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectionDeletedDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CarrierController_rename: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RenameConnectionDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectionDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    CarrierLifecycleController_reconnect: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReconnectCarrierDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectionDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    HealthController_live: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LiveDto"];
                };
            };
        };
    };
    HealthController_ready: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReadyDto"];
                };
            };
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReadyErrorDto"];
                };
            };
        };
    };
    AuthController_login: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LoginRequestDto"];
            };
        };
        responses: {
            /** @description Đăng nhập thành công */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LoginResponseDto"] | components["schemas"]["MfaRequiredResponseDto"];
                };
            };
            /** @description Yêu cầu không hợp lệ hoặc thiếu thông tin */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            /** @description Thông tin xác thực không chính xác */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            /** @description Origin không hợp lệ hoặc không được phép */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            /** @description Quá nhiều lần đăng nhập thất bại */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    AuthController_verifyMfa: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MfaVerifyRequestDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MfaVerifyResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    AuthController_cancelMfa: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LogoutResponseDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    AuthController_getSession: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Phiên làm việc hợp lệ */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionResponseDto"];
                };
            };
            /** @description Chưa đăng nhập hoặc phiên đã hết hạn */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    AuthController_logout: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Đăng xuất thành công */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LogoutResponseDto"];
                };
            };
            /** @description Origin không hợp lệ hoặc không được phép */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            /** @description Không thể thu hồi phiên do lỗi hệ thống */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    UserManagementController_create: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateOperatorDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OperatorCreatedDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    UserManagementController_reissue: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SetupLinkDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    UserManagementController_list: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UserListDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    UserManagementController_status: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StatusRequestDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ManagedUserResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    SetupPasswordController_setup: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetupPasswordDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SetupSuccessDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    FilterPreferenceController_list: {
        parameters: {
            query: {
                feature: "retail";
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FilterPreferencePageDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    FilterPreferenceController_create: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateFilterPreferenceDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FilterPreferenceResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    FilterPreferenceController_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FilterPreferenceResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    FilterPreferenceController_replace: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReplaceFilterPreferenceDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FilterPreferenceResponseDto"];
                };
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
    FilterPreferenceController_delete: {
        parameters: {
            query: {
                expectedRevision: number;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorDto"];
                };
            };
        };
    };
}
