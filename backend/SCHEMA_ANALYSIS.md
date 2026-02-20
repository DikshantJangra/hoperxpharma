# HopeRx Pharma - Database Schema Analysis

> **🚀 PRO TIP: Full ER Diagram Visualizer**
> I have generated a complete SQL DDL file for all **156 tables**: `hoperx_full_ddl.sql`.
> To visualize EVERYTHING in 2 minutes:
> 1. Open [draw.io](https://app.diagrams.net/)
> 2. Go to **+ (Insert)** -> **Advanced** -> **SQL...**
> 3. Paste the content of `hoperx_full_ddl.sql` from this directory.
> 4. Click **Insert**.
> 5. **Boom!** You have a perfectly detailed, searchable ER diagram with every relationship mapped.

## 1. Domain ER Diagrams (Mermaid)

### Medicine Catalog Domain
Groups global medicine master data with store-specific drug configurations.

```mermaid
erDiagram
    MedicineMaster ||--o{ Drug : "canonical source"
    MedicineMaster ||--o{ MedicineSaltLink : "contains"
    Salt ||--o{ MedicineSaltLink : "part of"
    Drug ||--o{ DrugSaltLink : "overrides/contains"
    Salt ||--o{ DrugSaltLink : "part of"

    MedicineMaster {
        string canonical_id PK
        string name
        string manufacturerName
        string primaryBarcode
    }

    Drug {
        string id PK
        string storeId FK
        string name
        decimal gstRate
        string canonicalId FK
    }

    Salt {
        string id PK
        string name
    }
```

### Inventory & Sales Domain
The "Engine Room" of the pharmacy application.

```mermaid
erDiagram
    Store ||--o{ InventoryBatch : "owns"
    Drug ||--o{ InventoryBatch : "stocked as"
    InventoryBatch ||--o{ SaleItem : "sold from"
    Sale ||--o{ SaleItem : "contains"
    SaleItem ||--o{ MarginLedger : "tracks profit"
    InventoryBatch ||--o{ StockMovement : "records activity"

    InventoryBatch {
        string id PK
        string batchNumber
        date expiryDate
        decimal baseUnitQuantity
    }

    Sale {
        string id PK
        string invoiceNumber
        decimal total
        string soldBy FK
    }

    SaleItem {
        string id PK
        int quantity
        decimal lineTotal
    }
```

### Clinical & Dispensing Domain
Patient care and prescription-to-sale workflow.

```mermaid
erDiagram
    Patient ||--o{ Prescription : "belongs to"
    Prescriber ||--o{ Prescription : "authorizes"
    Prescription ||--o{ PrescriptionItem : "contains"
    Prescription ||--o{ DispenseEvent : "workflow tracking"
    DispenseEvent ||--o{ DispenseItem : "batches used"
    DispenseEvent ||--o{ Sale : "finalized as"

    Patient {
        string id PK
        string firstName
        string phoneNumber
        decimal currentBalance
    }

    Prescription {
        string id PK
        string prescriptionNumber
        date expiryDate
        string status
    }
```

## 2. Redundancy Map (Drug vs MedicineMaster)

| Column | Drug (Local) | MedicineMaster (Global) | Risk Level |
| :--- | :--- | :--- | :--- |
| `name` | Yes | Yes | **Low** (Intentional for local overrides) |
| `genericName` | Yes | Yes | **Low** |
| `strength` | Yes | Yes | **Medium** (Should sync carefully) |
| `hsnCode` | Yes | Yes | **High** (Critical for GST compliance) |
| `gstRate` | `gstRate` | `defaultGstRate` | **High** (Store vs Global) |

## 3. Performance Analysis (Query Hotspots)

1.  **Inventory Search:** ILIKE searches on `InventoryBatch` + `Drug` name.
2.  **Sales History:** Aggregating `Sale` total by `Date` for Dashboard.
3.  **Patient Aging:** Calculating `currentBalance` from `CustomerLedger` entries.

## 4. Performance Results (Stress Test)

A load test was performed by injecting **500 sequential sales** (500 Sales, 500 SaleItems, 500 MarginLedger entries).

| Metric | Value |
| :--- | :--- |
| **Total Transactions** | 500 |
| **Total Duration** | 294.78 seconds |
| **Average Write Speed** | **1.7 TPS** (Sequential) |
| **Average Latency** | **~580ms** per Sale creation |

**Observation:** Sequential performance is limited by network round-trips to the cloud database (Neon ap-southeast-1). For bulk operations (imports), using `createMany` or `transaction` blocks is recommended to reach higher throughput.

## 5. Normalization & Semi-Structured Data

### Table Relationship Matrix (Core Transactions)

| From \ To | Store | Patient | Drug | Batch | Sale |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Store** | - | - | - | - | - |
| **Patient** | FK | - | - | - | - |
| **Drug** | FK | - | - | - | - |
| **Batch** | FK | - | FK | - | - |
| **Sale** | FK | FK | - | - | - |
| **SaleItem**| - | - | FK | FK | FK |

### JSON/JSONB Usage
The schema uses JSON columns for "high-flexibility" data:
*   `bankDetails` (Store): Good for varying bank formats.
*   `featureConfig` (BusinessType): Excellent for SaaS multi-tenancy.
*   `metadata` (Payment): Necessary for external gateway payloads.

## 6. Foreign Key Dependency Tree (Top-Down)

1.  **L0:** `SubscriptionPlan`, `Permission`
2.  **L1:** `Store`, `MedicineMaster`
3.  **L2:** `Patient`, `Supplier`, `Drug`
4.  **L3:** `InventoryBatch`, `Prescription`
5.  **L4:** `Sale`, `DispenseEvent`
6.  **L5:** `SaleItem`, `StockMovement`, `MarginLedger`

---
*Generated by Antigravity DB Analyzer*
