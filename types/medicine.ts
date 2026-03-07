// Medicine Master schema (from MedicineMaster table)
export interface Medicine {
    id: string;
    name: string;
    genericName?: string;
    strength?: string;
    form?: string;
    manufacturerName?: string;
    schedule?: string;
    compositionText?: string;
    primaryBarcode?: string;
    status?: string;
    usageCount?: number;
    requiresPrescription?: boolean;
    price?: number; // Optional - may not be in master data
    packSize?: string; // Pack size information
    composition?: string; // Alias for compositionText
    type?: string; // Alias for form
    discontinued?: boolean; // Derived from status
    hsnCode?: string; // HSN Code for GST
    gstRate?: number; // GST Tax Rate
    isDiscountInclusive?: boolean; // Whether discount is inclusive in price
}

export interface MedicineSearchIndex {
    version: string;
    generatedAt: string;
    totalRecords: number;
    medicines: Medicine[];
}

export interface MedicineSearchResult extends Medicine {
    score: number;
    match?: {
        name?: string[];
        composition?: string[];
        manufacturer?: string[];
    };
}
