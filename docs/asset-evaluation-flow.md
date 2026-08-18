# PropTech — Asset Evaluation Flow

The Asset Evaluation module should extend the existing Lao Land Title Deed Database without mixing official title records, customer-entered information, and valuation results.

## 1. End-to-End Customer Flow

```mermaid
flowchart TD
    A["Register Account"] --> B["Verify Contact"]
    B --> C["Complete Customer Profile"]
    C --> D["Create or Claim Asset"]
    D --> E["Enter Asset Information"]
    E --> F["Upload Ownership Evidence"]
    F --> G["Create Evaluation Request"]
    G --> H["Validate Required Data"]
    H --> I["Calculate Baseline Value"]
    I --> J["Apply Adjustment Criteria"]
    J --> K["Generate Evaluation Result"]
    K --> L["Customer Reviews Result"]
    L --> M["Save Asset to Portfolio"]
```

### Stage 1 — Username Registration

Required fields:

* Username
* Mobile number
* Email address, if available
* Password or passwordless authentication
* Terms and privacy consent
* Preferred language: Lao or English

System outputs:

* `user_id`
* Account status
* Contact-verification status
* Registration timestamp
* Authentication and security audit record

Recommended account statuses:

```text
PENDING_VERIFICATION
ACTIVE
SUSPENDED
LOCKED
CLOSED
```

---

### Stage 2 — Profile Update

The customer completes their personal or organizational profile.

#### Individual customer

* Full name in Lao
* Full name in English
* Date of birth
* Nationality
* National ID or passport reference
* Occupation
* Mobile number
* Email
* Current address
* Province, district and village

#### Organization

* Legal entity name
* Enterprise registration number
* Tax identification number
* Authorized representative
* Registered address
* Contact information

The profile should support verification levels:

| Level                    | Meaning                                  |
| ------------------------ | ---------------------------------------- |
| `BASIC`                  | Contact information verified             |
| `IDENTITY_VERIFIED`      | Identity documents verified              |
| `OWNERSHIP_VERIFIED`     | Ownership of at least one asset verified |
| `ENHANCED_DUE_DILIGENCE` | Additional compliance review completed   |

---

### Stage 3 — Customer/Self Asset Evaluation

The customer initiates a self-service valuation request.

The system must clearly label the output as:

> Indicative Asset Evaluation — not an official government valuation, bank valuation, or certified appraisal.

Evaluation types:

* Self-evaluation
* Automated valuation
* Assisted evaluation
* Certified-appraiser evaluation
* Bank or institutional evaluation

For the initial release, implement:

```text
SELF_EVALUATION
AUTOMATED_INDICATIVE
```

Professional and institutional valuation workflows can be added later.

---

### Stage 4 — Add Asset Under User Profile

An asset should be connected to the user through a separate ownership or relationship table. Do not place `user_id` directly on the asset as the only ownership mechanism because one asset may have:

* Multiple owners
* Husband-and-wife ownership
* Corporate ownership
* An authorized representative
* A borrower who is not the legal owner
* Previous and current owners

#### Asset onboarding options

1. Enter a land-title identification number.
2. Scan a barcode or QR code.
3. Search the existing land-title database.
4. Manually enter asset information.
5. Claim an existing asset record.
6. Register an asset without an available title deed.

#### Asset–user relationships

```text
OWNER
CO_OWNER
SPOUSE
AUTHORIZED_REPRESENTATIVE
BENEFICIAL_OWNER
BORROWER
VALUATION_REQUESTER
PROPERTY_MANAGER
```

Ownership claims should remain `PENDING` until supporting evidence is verified.

---

## 2. Evaluation Workflow

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted
    Submitted --> DataValidation
    DataValidation --> NeedsInformation
    NeedsInformation --> Submitted
    DataValidation --> Eligible
    Eligible --> Calculating
    Calculating --> Evaluated
    Evaluated --> Accepted
    Evaluated --> Disputed
    Disputed --> UnderReview
    UnderReview --> Superseded
    Accepted --> Expired
```

Recommended statuses:

```text
DRAFT
SUBMITTED
DATA_VALIDATION
NEEDS_INFORMATION
ELIGIBLE
CALCULATING
EVALUATED
ACCEPTED
DISPUTED
UNDER_REVIEW
SUPERSEDED
EXPIRED
CANCELLED
```

## 3. Asset Information Required for Evaluation

### A. Legal identity

* Internal asset ID
* Land-title deed ID
* Cadastral reference
* Barcode or printed title ID
* Title type
* Issue date and issue number
* Issuing authority
* Ownership type
* Acquisition method
* Encumbrances and restrictions

This should reference the existing Lao Land Title Deed Database instead of duplicating the official record.

### B. Location

* Province
* District
* Village
* Geographic coordinates
* Road or access information
* Administrative zone
* Urban, suburban or rural classification
* Distance from relevant landmarks

### C. Land characteristics

* Total land area
* Land-use category
* Frontage
* Plot depth
* Plot shape
* Topography
* Road access
* Utility availability
* Flood or environmental exposure
* Development restrictions

### D. Building characteristics

If the asset contains a building:

* Building type
* Construction year
* Number of floors
* Gross floor area
* Usable area
* Construction materials
* Condition
* Occupancy status
* Renovation history
* Remaining useful life

### E. Supporting evidence

* Land-title deed image
* Site photographs
* Building photographs
* Survey or boundary map
* Ownership documents
* Construction permit
* Tax or fee documents
* Previous valuation report
* Sale or purchase agreement

---

## 4. Recommended Database Structure

### Identity and profile

| Table                   | Purpose                             |
| ----------------------- | ----------------------------------- |
| `users`                 | Authentication account              |
| `user_credentials`      | Authentication methods              |
| `customer_profiles`     | Individual or organization profile  |
| `customer_addresses`    | Customer address history            |
| `identity_documents`    | Identity-verification references    |
| `profile_verifications` | Verification decisions and evidence |

### Asset registry

| Table                | Purpose                                      |
| -------------------- | -------------------------------------------- |
| `assets`             | Master asset identity                        |
| `land_parcels`       | Land-specific information                    |
| `buildings`          | Buildings associated with a parcel           |
| `asset_addresses`    | Structured asset location                    |
| `asset_geometries`   | Coordinates and parcel boundaries            |
| `asset_documents`    | Title, image and supporting files            |
| `asset_parties`      | Users and organizations related to the asset |
| `ownership_claims`   | Customer claims against an asset             |
| `asset_encumbrances` | Mortgage, lease, seizure or restriction      |
| `asset_history`      | Ownership and material-change history        |

### Evaluation

| Table                        | Purpose                                    |
| ---------------------------- | ------------------------------------------ |
| `evaluation_requests`        | Customer's valuation request               |
| `evaluation_asset_snapshots` | Frozen asset data used for a valuation     |
| `valuation_methods`          | Comparable, cost, income or hybrid methods |
| `valuation_models`           | Versioned valuation model definitions      |
| `evaluation_comparables`     | Comparable transactions or listings        |
| `evaluation_adjustments`     | Price-increase and reduction criteria      |
| `evaluation_results`         | Final calculated values                    |
| `evaluation_reports`         | Customer-facing reports                    |
| `evaluation_reviews`         | Dispute and professional-review records    |
| `market_price_observations`  | Market transaction and listing evidence    |

### Governance

| Table                | Purpose                                 |
| -------------------- | --------------------------------------- |
| `consent_records`    | Data-processing and sharing consent     |
| `audit_events`       | Immutable activity trail                |
| `workflow_events`    | Evaluation status history               |
| `data_sources`       | Provenance of information               |
| `model_versions`     | Model, rules and formula versions       |
| `access_grants`      | Permission to access an asset           |
| `data_quality_flags` | Missing, conflicting or suspicious data |

---

## 5. Critical Table Relationships

```mermaid
erDiagram
    USER ||--|| CUSTOMER_PROFILE : has
    USER ||--o{ ASSET_PARTY : participates
    ASSET ||--o{ ASSET_PARTY : relates
    ASSET ||--o{ EVALUATION_REQUEST : evaluated
    EVALUATION_REQUEST ||--|| ASSET_SNAPSHOT : freezes
    EVALUATION_REQUEST ||--o{ EVALUATION_ADJUSTMENT : applies
    EVALUATION_REQUEST ||--o{ EVALUATION_RESULT : produces
    VALUATION_MODEL ||--o{ EVALUATION_RESULT : calculates
```

## 6. Evaluation Calculation Model

The initial valuation engine can use:

```text
Baseline Value = Reference Price per m² × Eligible Land Area
```

Future criteria can modify the baseline:

```text
Adjusted Value = Baseline Value × ∏(1 + Adjustment Rate) + Building Value
```

Example:

| Criterion             | Adjustment |
| --------------------- | ---------: |
| Main-road frontage    |       +10% |
| Commercial zone       |       +15% |
| Irregular plot        |        −7% |
| Flood exposure        |       −12% |
| Complete utilities    |        +5% |
| Ownership restriction |       −10% |

Every adjustment must retain:

* Criterion ID
* Criterion version
* Input value
* Adjustment percentage or amount
* Source of evidence
* Reason
* Rule or model version
* Calculation timestamp

The system should never overwrite an old valuation. A new request produces a new immutable asset snapshot and result.

---

## 7. Minimum Viable Product Scope

### Release 1

* User registration and authentication
* Customer profile
* Create or claim an asset
* Link asset with an existing title-deed record
* Enter land and location information
* Upload asset evidence
* Basic price-per-square-metre calculation
* Generate an indicative evaluation
* Store assets under the customer portfolio
* Full calculation and activity audit trail

### Release 2

* Location-based reference prices
* Positive and negative adjustment criteria
* Comparable-property selection
* Building evaluation
* Ownership verification
* Evaluation report PDF
* Customer dispute and correction workflow

### Release 3

* GIS and parcel-map integration
* Automated Valuation Model
* Bank and appraiser workflows
* API access for financial institutions
* Confidence scoring
* Fraud and anomaly detection
* Portfolio monitoring and revaluation alerts

## Important Design Decision

The platform should maintain three distinct records:

1. **Official land-title record** — authoritative legal data.
2. **Customer asset profile** — customer-provided and verified supplementary data.
3. **Evaluation snapshot and result** — immutable evidence of exactly what information and rules produced a price.

This separation protects data integrity, supports future institutional adoption, and prevents a customer profile update from silently changing a historical evaluation.

> Source note (carried from the original document): "I could not retrieve the shared
> ChatGPT page directly. This design therefore uses the existing Lao Land Title Deed
> model from the PropTech project and is ready to reconcile against the shared
> database once its schema or exported content is provided."

<!-- Editorial note: §6 formulas in the source used LaTeX-style bracket notation
     that does not render in Markdown; converted to equivalent plain-text form.
     No values or semantics were changed. -->
