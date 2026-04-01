import React from 'react';

/**
 * Stock Display Utility
 * 
 * Helper to display stock quantities with proper units and styling.
 * Supports both string formatting and JSX rendering for UI components.
 */

/**
 * Capitalizes and cleans up unit names for display
 * e.g., "tablet" -> "Tablet", "strip" -> "Strip"
 */
export function formatUnitName(unit: string): string {
    if (!unit) return '';

    // Units that should remain lowercase or have specific formatting
    const lowercaseUnits = ['ml', 'mg', 'gm', 'kg'];
    const lowerUnit = unit.toLowerCase();

    if (lowercaseUnits.includes(lowerUnit)) {
        return lowerUnit;
    }

    // Capitalize first letter for others
    return lowerUnit.charAt(0).toUpperCase() + lowerUnit.slice(1);
}

interface FormatOptions {
    showUnit?: boolean;
    showBothUnits?: boolean;
    preferDisplayUnit?: boolean;
    forceBoth?: boolean;
}

export function formatStockQuantity(
    batch: any,
    options: FormatOptions = {}
): string {
    const {
        showUnit = true,
        showBothUnits = false,
        preferDisplayUnit = true,
        forceBoth = false
    } = options;

    // Use baseUnitQuantity as the single source of truth
    const baseQuantity = Number(batch.baseUnitQuantity ?? batch.totalStock ?? batch.stock ?? 0);

    // CRITICAL FIX: Get unit information with proper fallback chain
    // Priority: batch.drug.baseUnit > batch.baseUnit > derive from form > 'Unit'
    const baseUnit = batch.drug?.baseUnit || batch.baseUnit || deriveBaseUnitFromForm(batch.drug?.form || batch.form) || 'Unit';
    const displayUnit = batch.drug?.displayUnit || batch.displayUnit || batch.unit || baseUnit;

    // Get conversion factor - support multiple structures
    // CRITICAL: Only use conversion if baseUnit and displayUnit are different
    let conversionFactor = 1;

    if (baseUnit !== displayUnit) {
        // Priority: batch.unitsPerPack > batch.tabletsPerStrip (legacy) > drug.unitsPerPack > unitConfigurations > 1
        conversionFactor = batch.unitsPerPack || batch.tabletsPerStrip || batch.drug?.unitsPerPack || batch.drug?.tabletsPerStrip || batch.conversionFactor || batch.conversion || 1;

        if (batch.drug?.unitConfigurations) {
            const config = batch.drug.unitConfigurations.find(
                (c: any) => c.parentUnit === displayUnit && c.childUnit === baseUnit
            );
            if (config) conversionFactor = Number(config.conversion) || conversionFactor;
        } else if (batch.unitConfigurations) {
            const config = batch.unitConfigurations.find(
                (c: any) => c.parentUnit === displayUnit && c.childUnit === baseUnit
            );
            if (config) conversionFactor = Number(config.conversion) || conversionFactor;
        }
    }

    if (!showUnit) {
        if (preferDisplayUnit && conversionFactor > 1) {
            return (baseQuantity / conversionFactor).toFixed(2).replace(/\.00$/, '');
        }
        return baseQuantity.toString();
    }

    const formattedBaseUnit = formatUnitName(baseUnit);
    const formattedDisplayUnit = formatUnitName(displayUnit);

    // If units differ but no conversion factor, show base unit only
    if (baseUnit !== displayUnit && conversionFactor === 1) {
        const unitLabel = baseQuantity === 1 ? formattedBaseUnit : `${formattedBaseUnit}s`;
        return `${baseQuantity} ${unitLabel}`;
    }

    // Case: Multi-unit conversion exists
    if (conversionFactor > 1) {
        const displayQty = Math.floor(baseQuantity / conversionFactor);
        const remainingBaseQty = Math.round(baseQuantity % conversionFactor);

        const displayLabel = displayQty === 1 ? formattedDisplayUnit : `${formattedDisplayUnit}s`;
        const baseLabel = remainingBaseQty === 1 ? formattedBaseUnit : `${formattedBaseUnit}s`;

        // If forceBoth or mixed, show both
        if (forceBoth || showBothUnits || remainingBaseQty > 0) {
            return `${displayQty} ${displayLabel}, ${remainingBaseQty} ${baseLabel}`;
        }

        // Otherwise show just display unit
        return `${displayQty} ${displayLabel}`;
    }

    // Default: Show base unit
    const unitLabel = baseQuantity === 1 ? formattedBaseUnit : `${formattedBaseUnit}s`;
    return `${baseQuantity} ${unitLabel}`;
}

// Helper function to derive base unit from form
function deriveBaseUnitFromForm(form: string | undefined): string {
    if (!form) return 'Unit';
    
    const formLower = form.toLowerCase();
    
    // Divisible products
    if (formLower.includes('tablet') || formLower.includes('capsule') || formLower.includes('pill')) {
        return 'Tablet';
    }
    
    // Liquid products
    if (formLower.includes('syrup') || formLower.includes('suspension') || 
        formLower.includes('solution') || formLower.includes('liquid') || 
        formLower.includes('drop')) {
        return 'Bottle';
    }
    
    if (formLower.includes('injection')) {
        return 'Vial';
    }
    
    // Semi-solid products
    if (formLower.includes('cream') || formLower.includes('ointment') || formLower.includes('gel')) {
        return 'Tube';
    }
    
    if (formLower.includes('powder') || formLower.includes('granule')) {
        return 'Sachet';
    }
    
    // Other forms
    if (formLower.includes('inhaler')) return 'Inhaler';
    if (formLower.includes('patch')) return 'Patch';
    
    return 'Unit';
}

/**
 * Renders stock quantity as a React fragment with styled (small) unit labels.
 */
export function renderStockQuantity(
    batch: any,
    options: FormatOptions & { className?: string; unitClassName?: string } = {}
) {
    const {
        className = "font-medium text-gray-900",
        unitClassName = "text-[10px] sm:text-xs text-gray-400 font-normal ml-0.5 uppercase tracking-tight",
        forceBoth = true,
        preferDisplayUnit = true
    } = options;

    const baseQuantity = Number(batch.baseUnitQuantity ?? batch.totalStock ?? batch.stock ?? 0);
    
    // CRITICAL FIX: Use proper fallback chain with form-based derivation
    const baseUnit = batch.drug?.baseUnit || batch.baseUnit || deriveBaseUnitFromForm(batch.drug?.form || batch.form) || 'Unit';
    const displayUnit = batch.drug?.displayUnit || batch.displayUnit || batch.unit || baseUnit;

    let conversionFactor = 1;

    // Only apply conversion if preferDisplayUnit is true and units differ
    if (preferDisplayUnit && baseUnit !== displayUnit) {
        conversionFactor = batch.unitsPerPack || batch.tabletsPerStrip || batch.drug?.unitsPerPack || batch.drug?.tabletsPerStrip || batch.conversionFactor || batch.conversion || 1;

        if (batch.drug?.unitConfigurations) {
            const config = batch.drug.unitConfigurations.find(
                (c: any) => c.parentUnit === displayUnit && c.childUnit === baseUnit
            );
            if (config) conversionFactor = Number(config.conversion) || conversionFactor;
        } else if (batch.unitConfigurations) {
            const config = batch.unitConfigurations.find(
                (c: any) => c.parentUnit === displayUnit && c.childUnit === baseUnit
            );
            if (config) conversionFactor = Number(config.conversion) || conversionFactor;
        }
    }

    const formattedBaseUnit = formatUnitName(baseUnit);
    const formattedDisplayUnit = formatUnitName(displayUnit);

    // If units differ but no conversion factor (or conversion disabled), show base unit only
    if (!preferDisplayUnit || (baseUnit !== displayUnit && conversionFactor === 1)) {
        const unitLabel = baseQuantity === 1 ? formattedBaseUnit : `${formattedBaseUnit}s`;
        return (
            <span className={`inline-flex items-baseline ${className}`}>
                {baseQuantity}
                <span className={unitClassName}>{unitLabel}</span>
            </span>
        );
    }

    if (conversionFactor > 1) {
        const displayQty = Math.floor(baseQuantity / conversionFactor);
        const remainingBaseQty = Math.round(baseQuantity % conversionFactor);

        const displayLabel = displayQty === 1 ? formattedDisplayUnit : `${formattedDisplayUnit}s`;
        const baseLabel = remainingBaseQty === 1 ? formattedBaseUnit : `${formattedBaseUnit}s`;

        return (
            <div className={`inline-flex items-baseline flex-wrap gap-x-2 ${className}`}>
                <span className="flex items-baseline">
                    {displayQty}
                    <span className={unitClassName}>{displayLabel}</span>
                </span>
                {(forceBoth || remainingBaseQty > 0) && (
                    <span className="flex items-baseline">
                        {remainingBaseQty}
                        <span className={unitClassName}>{baseLabel}</span>
                    </span>
                )}
            </div>
        );
    }

    const unitLabel = baseQuantity === 1 ? formattedBaseUnit : `${formattedBaseUnit}s`;
    return (
        <span className={`inline-flex items-baseline ${className}`}>
            {baseQuantity}
            <span className={unitClassName}>{unitLabel}</span>
        </span>
    );
}

export function getStockStatus(batch: any): {
    status: 'OK' | 'LOW' | 'CRITICAL' | 'OUT';
    color: string;
} {
    const quantity = Number(batch.baseUnitQuantity ?? 0);
    const threshold = batch.drug?.lowStockThresholdBase ?? batch.drug?.lowStockThreshold ?? 0;

    if (quantity === 0) {
        return { status: 'OUT', color: 'text-red-600' };
    }

    if (threshold > 0 && quantity <= threshold * 0.5) {
        return { status: 'CRITICAL', color: 'text-orange-600' };
    }

    if (threshold > 0 && quantity <= threshold) {
        return { status: 'LOW', color: 'text-yellow-600' };
    }

    return { status: 'OK', color: 'text-gray-700' };
}
