const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const PDFDocument = require('pdfkit');
const xlsx = require('xlsx');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');

class SmartImportService {
    constructor() {
        this.importConfigs = {
            'INVENTORY': {
                title: 'Inventory Import Guide',
                description: 'Import your existing stock levels and batches. The system tracks products by batch number and expiry.',
                required: ['Product Name', 'Batch Number', 'Expiry Date', 'MRP', 'Purchase Rate', 'Quantity'],
                optional: ['Supplier Name', 'HSN Code', 'Generic Name', 'Manufacturer', 'Rack/Shelf', 'Free Quantity', 'GST Rate', 'Base Unit', 'Display Unit', 'Tablets Per Strip', 'Form'],
                variations: {
                    'Product Name': ['product', 'item name', 'medicine name', 'description', 'particulars'],
                    'Batch Number': ['batch', 'batch no', 'lot no', 'batch code'],
                    'Expiry Date': ['expiry', 'exp date', 'valid up to', 'use before'],
                    'MRP': ['m.r.p', 'max retail price', 'mrp rate'],
                    'Purchase Rate': ['rate', 'ptr', 'purchase price', 'cost price', 'cp'],
                    'Quantity': ['qty', 'stock', 'closing stock', 'quantity', 'units'],
                    'Supplier Name': ['supplier', 'vendor', 'distributor', 'party name'],
                    'HSN Code': ['hsn', 'hsn/sac', 'hsn code'],
                    'Generic Name': ['salt', 'composition', 'generic', 'molecule'],
                    'Manufacturer': ['mfg', 'company', 'brand', 'manufacturer'],
                    'Rack/Shelf': ['location', 'rack', 'shelf', 'bin'],
                    'Base Unit': ['uom', 'base unit', 'unit', 'measure'],
                    'Display Unit': ['packaging', 'display unit', 'pack'],
                    'Tablets Per Strip': ['units per pack', 'conversion', 'tablets per strip', 'qty per pack'],
                    'Form': ['type', 'form', 'dosage form'],
                    'GST Rate': ['gst', 'gst rate', 'tax'],
                },
                rules: [
                    { title: 'Dates', desc: 'DD/MM/YYYY or MM/YYYY (e.g., 31/12/2025)' },
                    { title: 'Currency', desc: 'Numbers only. No symbols (e.g., 100.50)' },
                    { title: 'Batch', desc: 'Case-insensitive text (e.g., BATCH001)' }
                ]
            },
            'PATIENTS': {
                title: 'Patient Import Guide',
                description: 'Import your customer database. Phone numbers are unique identifiers.',
                required: ['Patient Name', 'Phone Number'],
                optional: ['Email', 'Gender', 'Date of Birth', 'Age', 'Address', 'City', 'Pincode', 'State'],
                variations: {
                    'Patient Name': ['name', 'customer name', 'patient', 'customer'],
                    'Phone Number': ['mobile', 'phone', 'contact', 'cell'],
                    'Email': ['e-mail', 'mail id', 'email'],
                    'Gender': ['sex', 'm/f', 'gender'],
                    'Date of Birth': ['dob', 'birth date', 'date of birth', 'birthdate'],
                    'Age': ['years', 'age', 'yrs'],
                    'Address': ['addr', 'residence', 'location', 'address'],
                    'City': ['town', 'district', 'city'],
                    'Pincode': ['zip', 'postal code', 'pin', 'pincode'],
                    'State': ['state', 'province', 'region']
                },
                rules: [
                    { title: 'Phone', desc: '10-digit mobile number (e.g., 9876543210)' },
                    { title: 'Name', desc: 'Full name in one cell (e.g., John Doe)' }
                ]
            },
            'SUPPLIERS': {
                title: 'Supplier Import Guide',
                description: 'Import your distributors and vendors.',
                required: ['Supplier Name', 'Phone Number'],
                optional: ['Email', 'GSTIN', 'Drug License', 'Address', 'City'],
                variations: {
                    'Supplier Name': ['vendor', 'distributor', 'party name', 'agency', 'name'],
                    'Phone Number': ['mobile', 'contact', 'office phone', 'phone'],
                    'Email': ['mail', 'contact email'],
                    'GSTIN': ['gst', 'gst no', 'gst number'],
                    'Drug License': ['dl no', 'drug lic', 'license'],
                    'Address': ['office address', 'location'],
                    'City': ['town', 'place']
                },
                rules: [
                    { title: 'GSTIN', desc: '15-character GST Identification Number' },
                    { title: 'Phone', desc: 'Valid 10-digit contact number' }
                ]
            },
            'SALES': {
                title: 'Sales History Import Guide',
                description: 'Import past sales. Each row should represent a line item in an invoice.',
                required: ['Invoice Number', 'Date', 'Patient Name', 'Product Name', 'Quantity', 'Amount'],
                optional: ['Refill Date', 'Doctor Name', 'Batch Number', 'Payment Mode'],
                variations: {
                    'Invoice Number': ['bill no', 'inv no', 'receipt no'],
                    'Date': ['bill date', 'invoice date', 'time'],
                    'Patient Name': ['customer', 'patient'],
                    'Product Name': ['item', 'drug', 'medicine'],
                    'Quantity': ['qty', 'units', 'sold qty'],
                    'Amount': ['total', 'net amount', 'price', 'value'],
                    'Refill Date': ['next refill', 'reminder'],
                    'Doctor Name': ['dr', 'prescriber'],
                    'Batch Number': ['batch'],
                    'Payment Mode': ['mode', 'payment type', 'cash/online']
                },
                rules: [
                    { title: 'Grouping', desc: 'Rows with same Invoice No. are grouped' },
                    { title: 'Date', desc: 'DD/MM/YYYY format (e.g., 15/01/2025)' }
                ]
            }
        };
    }

    /**
     * Generate enhanced PDF instructions for data import
     */
    generateInstructionPdf(type = 'INVENTORY') {
        const config = this.importConfigs[type] || this.importConfigs['INVENTORY'];
        const doc = new PDFDocument({ margin: 50, size: 'A4' });
        const buffers = [];

        doc.on('data', buffers.push.bind(buffers));

        // --- Styles ---
        const colors = {
            primary: '#10B981',
            secondary: '#374151',
            text: '#1F2937',
            lightGray: '#F3F4F6',
            white: '#FFFFFF',
        };

        // --- Header ---
        doc.rect(0, 0, doc.page.width, 100).fill(colors.lightGray);
        doc.fillColor(colors.primary)
            .fontSize(24)
            .font('Helvetica-Bold')
            .text(config.title, 50, 35, { align: 'left' });

        doc.fillColor(colors.secondary)
            .fontSize(10)
            .font('Helvetica')
            .text(config.description, 50, 70, { align: 'left' });

        doc.moveDown(4);

        // --- Helper: Draw Section Header ---
        const drawSectionHeader = (title, y) => {
            doc.rect(50, y, 500, 25).fill(colors.primary);
            doc.fillColor(colors.white)
                .fontSize(12)
                .font('Helvetica-Bold')
                .text(title, 60, y + 7);
        };

        // --- Helper: Draw Row ---
        const drawRow = (colName, variations, y, isOdd) => {
            if (isOdd) doc.rect(50, y, 500, 35).fill(colors.lightGray);

            doc.fillColor(colors.text)
                .fontSize(10)
                .font('Helvetica-Bold')
                .text(colName, 60, y + 10);

            const variationText = variations && variations.length > 0 ? variations.join(', ') : '—';
            doc.fillColor(colors.secondary)
                .fontSize(8)
                .font('Helvetica-Oblique')
                .text(`Accepted: ${variationText}`, 200, y + 10, { width: 340 });
        };

        let currentY = 120;

        // --- Warning ---
        doc.fillColor('#EF4444')
            .fontSize(10)
            .font('Helvetica-Bold')
            .text('IMPORTANT: Column names must match exactly as listed below.', 50, currentY);
        currentY += 20;

        // --- Required Columns Section ---
        drawSectionHeader('1. MANDATORY COLUMNS (Files must contain these)', currentY);
        currentY += 30;

        config.required.forEach((col, index) => {
            drawRow(col, config.variations[col], currentY, index % 2 === 0);
            currentY += 35;
        });

        currentY += 20;

        // --- Optional Columns Section ---
        if (config.optional && config.optional.length > 0) {
            if (currentY > 650) {
                doc.addPage();
                currentY = 50;
            }

            drawSectionHeader('2. OPTIONAL COLUMNS (Recommended for better data)', currentY);
            currentY += 30;

            config.optional.forEach((col, index) => {
                if (currentY > 750) {
                    doc.addPage();
                    currentY = 50;
                    drawSectionHeader('2. OPTIONAL COLUMNS (Continued)', currentY);
                    currentY += 30;
                }
                drawRow(col, config.variations[col], currentY, index % 2 === 0);
                currentY += 35;
            });
        }

        // --- Formatting Rules ---
        if (currentY > 600) {
            doc.addPage();
            currentY = 50;
        } else {
            currentY += 20;
        }

        doc.font('Helvetica-Bold').fontSize(14).fillColor(colors.text).text('Formatting Rules', 50, currentY);
        currentY += 20;

        const rules = [...(config.rules || []), { title: 'File Type', desc: 'CSV or Excel (.xlsx) formats only' }];

        let ruleX = 50;
        rules.forEach(rule => {
            if (ruleX + 240 > 550) {
                ruleX = 50;
                currentY += 60;
            }

            doc.rect(ruleX, currentY, 240, 50).strokeColor(colors.lightGray).stroke();
            doc.fillColor(colors.primary).fontSize(10).font('Helvetica-Bold').text(rule.title, ruleX + 10, currentY + 10);
            doc.fillColor(colors.secondary).fontSize(9).font('Helvetica').text(rule.desc, ruleX + 10, currentY + 25);

            ruleX += 250;
        });

        doc.end();

        return new Promise((resolve, reject) => {
            doc.on('end', () => {
                const pdfData = Buffer.concat(buffers);
                resolve(pdfData);
            });
            doc.on('error', reject);
        });
    }

    /**
     * Parse and map uploaded file to internal schema
     */
    async processImport(filePath, type = 'INVENTORY') {
        const config = this.importConfigs[type] || this.importConfigs['INVENTORY'];

        const ext = path.extname(filePath).toLowerCase();
        let rawData = [];

        if (ext === '.csv') {
            rawData = await this._parseCsv(filePath);
        } else if (['.xlsx', '.xls'].includes(ext)) {
            rawData = this._parseExcel(filePath);
        } else {
            throw new Error('Unsupported file format. Please upload CSV or Excel.');
        }

        if (!rawData || rawData.length === 0) {
            throw new Error('File is empty.');
        }

        // Normalize Headers
        const headers = Object.keys(rawData[0]);
        const mappedHeaders = this._mapHeaders(headers, config);
        this._validateMappedHeaders(mappedHeaders, config);

        // Process ALL Rows
        const processedRows = rawData.map((row, index) => {
            const processed = this._processRow(row, mappedHeaders, index + 1, type);
            // Include original row for reference/editing
            return {
                ...processed,
                original: row,
                rowIndex: index + 1
            };
        });

        const validRows = processedRows.filter(r => r.success);
        const errorRows = processedRows.filter(r => !r.success);

        // Transform valid data for backend compatibility
        const validDataTransformed = validRows.map(row => this._transformForBackend(row.data, type));

        return {
            total: rawData.length,
            success: validRows.length,
            errors: errorRows.length,
            isValid: errorRows.length === 0,
            rows: processedRows, // All rows with their status
            validData: validDataTransformed,
            errorDetails: errorRows.slice(0, 50).map(r => ({ row: r.rowIndex, errors: r.errors }))
        };
    }

    _parseCsv(filePath) {
        return new Promise((resolve, reject) => {
            const results = [];
            fs.createReadStream(filePath)
                .pipe(csv())
                .on('data', (data) => results.push(data))
                .on('end', () => resolve(results))
                .on('error', (err) => reject(err));
        });
    }

    _parseExcel(filePath) {
        const workbook = xlsx.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        return xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { raw: false, dateNF: 'dd/mm/yyyy' });
    }

    _mapHeaders(headers, config) {
        const headerMap = {};
        const usedColumns = new Set();

        headers.forEach(originalHeader => {
            // Clean the header: lowercase, remove non-alphanumeric, etc.
            const normalized = originalHeader.toLowerCase().trim();
            const cleanHeader = normalized.replace(/[^a-z0-9]/g, ''); // aggressive cleaning for fuzzy match
            let matched = false;

            for (const [standardCol, variations] of Object.entries(config.variations)) {
                // Also clean variations for comparison
                if (normalized === standardCol.toLowerCase() ||
                    variations.some(v => v.toLowerCase() === normalized ||
                        v.replace(/[^a-z0-9]/g, '') === cleanHeader)) {

                    if (!usedColumns.has(standardCol)) {
                        headerMap[originalHeader] = standardCol;
                        usedColumns.add(standardCol);
                        matched = true;
                        break;
                    }
                }
            }

            if (!matched) {
                for (const standardCol of [...config.required, ...(config.optional || [])]) {
                    if (normalized === standardCol.toLowerCase() && !usedColumns.has(standardCol)) {
                        headerMap[originalHeader] = standardCol;
                        usedColumns.add(standardCol);
                        break;
                    }
                }
            }
        });

        return headerMap;
    }

    _validateMappedHeaders(mappedHeaders, config) {
        const mappedValues = Object.values(mappedHeaders);
        const missing = config.required.filter(col => !mappedValues.includes(col));

        if (missing.length > 0) {
            throw new Error(`Missing required columns: ${missing.join(', ')}. Please refer to the instruction guide.`);
        }
    }

    _processRow(row, headerMap, rowIndex, type) {
        const processed = {};
        const errors = [];

        for (const [originalHeader, standardHeader] of Object.entries(headerMap)) {
            const value = row[originalHeader];

            try {
                processed[standardHeader] = this._formatValue(standardHeader, value);
            } catch (e) {
                errors.push(`${standardHeader}: ${e.message}`);
            }
        }

        // Type-specific validation
        const typeErrors = this._validateRowByType(processed, type, rowIndex);
        errors.push(...typeErrors);

        if (errors.length > 0) {
            return { success: false, row: rowIndex, errors };
        }

        return { success: true, data: processed };
    }

    _validateRowByType(row, type, rowIndex) {
        const errors = [];

        switch (type) {
            case 'INVENTORY':
                return this._validateInventoryRow(row);
            case 'PATIENTS':
                return this._validatePatientRow(row);
            case 'SUPPLIERS':
                return this._validateSupplierRow(row);
            case 'SALES':
                return this._validateSalesRow(row);
            default:
                return [];
        }
    }

    _validateInventoryRow(row) {
        const errors = [];

        // Required field validation
        if (!row['Product Name'] || row['Product Name'].trim().length < 2) {
            errors.push('Product Name must be at least 2 characters');
        }
        if (!row['Batch Number'] || row['Batch Number'].trim().length < 3) {
            errors.push('Batch Number must be at least 3 characters');
        }
        if (!row['MRP'] || row['MRP'] <= 0) {
            errors.push('MRP must be greater than 0');
        }
        if (!row['Purchase Rate'] || row['Purchase Rate'] <= 0) {
            errors.push('Purchase Rate must be greater than 0');
        }
        if (row['MRP'] && row['Purchase Rate'] && row['MRP'] < row['Purchase Rate']) {
            errors.push('MRP must be greater than or equal to Purchase Rate');
        }
        if (!row['Quantity'] || row['Quantity'] <= 0) {
            errors.push('Quantity must be greater than 0');
        }
        if (!row['Expiry Date']) {
            errors.push('Expiry Date is required');
        }

        return errors;
    }

    _validatePatientRow(row) {
        const errors = [];

        // Required field validation
        if (!row['Patient Name'] || row['Patient Name'].trim().length < 2) {
            errors.push('Patient Name must be at least 2 characters');
        }
        if (!row['Phone Number'] || !/^[6-9]\d{9}$/.test(row['Phone Number'])) {
            errors.push('Valid 10-digit Indian mobile number is required');
        }
        if (row['Email'] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row['Email'])) {
            errors.push('Email format is invalid');
        }
        if (row['Age'] && (row['Age'] < 0 || row['Age'] > 150)) {
            errors.push('Age must be between 0 and 150');
        }
        if (row['Pincode'] && !/^\d{6}$/.test(row['Pincode'])) {
            errors.push('Pincode must be 6 digits');
        }

        return errors;
    }

    _validateSupplierRow(row) {
        const errors = [];

        // Required field validation
        if (!row['Supplier Name'] || row['Supplier Name'].trim().length < 2) {
            errors.push('Supplier Name must be at least 2 characters');
        }
        if (!row['Phone Number'] || !/^[6-9]\d{9}$/.test(row['Phone Number'])) {
            errors.push('Valid 10-digit Indian mobile number is required');
        }
        if (row['Email'] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row['Email'])) {
            errors.push('Email format is invalid');
        }
        if (row['GSTIN'] && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(row['GSTIN'])) {
            errors.push('Valid 15-character GSTIN is required');
        }

        return errors;
    }

    _validateSalesRow(row) {
        const errors = [];

        // Required field validation
        if (!row['Invoice Number'] || row['Invoice Number'].trim().length < 1) {
            errors.push('Invoice Number is required');
        }
        if (!row['Date']) {
            errors.push('Date is required');
        } else if (row['Date'] > new Date()) {
            errors.push('Date cannot be in the future');
        }
        if (!row['Patient Name'] || row['Patient Name'].trim().length < 2) {
            errors.push('Patient Name must be at least 2 characters');
        }
        if (!row['Product Name'] || row['Product Name'].trim().length < 2) {
            errors.push('Product Name must be at least 2 characters');
        }
        if (!row['Quantity'] || row['Quantity'] <= 0) {
            errors.push('Quantity must be greater than 0');
        }
        if (!row['Amount'] || row['Amount'] <= 0) {
            errors.push('Amount must be greater than 0');
        }

        return errors;
    }

    _transformForBackend(row, type) {
        // Transform user-friendly column names to backend expected field names
        const transformed = { ...row };

        if (type === 'SUPPLIERS') {
            // Map UI columns to backend fields
            if (row['Supplier Name']) {
                transformed.name = row['Supplier Name'];
            }
            if (row['Phone Number']) {
                transformed.phone = row['Phone Number'];
            }
        } else if (type === 'INVENTORY') {
            // Ensure all inventory fields are preserved with correct names
            // Backend expects these exact column names
            return {
                'Product Name': row['Product Name'],
                'Batch Number': row['Batch Number'],
                'Expiry Date': row['Expiry Date'],
                'MRP': row['MRP'],
                'Purchase Rate': row['Purchase Rate'],
                'Quantity': row['Quantity'],
                'Supplier Name': row['Supplier Name'],
                'HSN Code': row['HSN Code'],
                'Generic Name': row['Generic Name'],
                'Manufacturer': row['Manufacturer'],
                'Rack/Shelf': row['Rack/Shelf'],
                'Free Quantity': row['Free Quantity'],
                'GST Rate': row['GST Rate'],
                'Base Unit': row['Base Unit'],
                'Display Unit': row['Display Unit'],
                'Tablets Per Strip': row['Tablets Per Strip'],
                'Form': row['Form']
            };
        } else if (type === 'SALES') {
            // Ensure all sales fields are preserved with correct names
            // Backend expects these exact column names
            return {
                'Invoice Number': row['Invoice Number'],
                'Date': row['Date'],
                'Patient Name': row['Patient Name'],
                'Product Name': row['Product Name'],
                'Quantity': row['Quantity'],
                'Amount': row['Amount'],
                'Refill Date': row['Refill Date'],
                'Doctor Name': row['Doctor Name'],
                'Batch Number': row['Batch Number'],
                'Payment Mode': row['Payment Mode']
            };
        }

        return transformed;
    }

    _formatValue(key, value) {
        if (value === undefined || value === null) return null;
        const stringValue = String(value).trim();
        if (stringValue === '') return null;

        switch (key) {
            case 'Quantity':
            case 'Free Quantity':
            case 'Tablets Per Strip': {
                if (typeof value === 'number') return Math.floor(value);
                const cleanValue = stringValue.replace(/,/g, '');
                const parsedInt = parseInt(cleanValue, 10);
                if (isNaN(parsedInt) || parsedInt < 0) {
                    throw new Error('must be a positive number');
                }
                return parsedInt;
            }
            case 'Age': {
                if (typeof value === 'number') return Math.floor(value);
                const cleanValue = stringValue.replace(/,/g, '');
                const parsedInt = parseInt(cleanValue, 10);
                if (isNaN(parsedInt)) return null; // Age is optional
                if (parsedInt < 0 || parsedInt > 150) {
                    throw new Error('must be between 0 and 150');
                }
                return parsedInt;
            }
            case 'MRP':
            case 'Purchase Rate':
            case 'Amount': {
                if (typeof value === 'number') {
                    if (value <= 0) throw new Error('must be greater than 0');
                    return value;
                }
                const cleanValue = stringValue.replace(/[^0-9.]/g, '');
                const parsedFloat = parseFloat(cleanValue);
                if (isNaN(parsedFloat) || parsedFloat <= 0) {
                    throw new Error('must be a positive number greater than 0');
                }
                return parsedFloat;
            }
            case 'GST Rate': {
                if (typeof value === 'number') return Math.max(0, value);
                const cleanValue = stringValue.replace(/[^0-9.]/g, '');
                const parsedFloat = parseFloat(cleanValue);
                if (isNaN(parsedFloat)) return 0;
                if (parsedFloat < 0 || parsedFloat > 100) {
                    throw new Error('must be between 0 and 100');
                }
                return parsedFloat;
            }
            case 'Expiry Date':
            case 'Date':
            case 'Refill Date':
            case 'Date of Birth':
                return this._parseDate(stringValue);
            case 'Phone Number': {
                const phone = stringValue.replace(/\D/g, '');
                if (phone.length < 10) throw new Error('must be at least 10 digits');
                if (phone.length > 10) {
                    // Take last 10 digits for Indian numbers
                    return phone.slice(-10);
                }
                if (!/^[6-9]/.test(phone)) {
                    throw new Error('must start with 6, 7, 8, or 9 for Indian mobile numbers');
                }
                return phone;
            }
            case 'GSTIN': {
                const gstin = stringValue.toUpperCase().trim();
                if (gstin.length === 0) return null;
                if (gstin.length !== 15) {
                    throw new Error('must be exactly 15 characters');
                }
                if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin)) {
                    throw new Error('invalid GSTIN format');
                }
                return gstin;
            }
            case 'Email': {
                if (!stringValue) return null;
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stringValue)) {
                    throw new Error('invalid email format');
                }
                return stringValue.toLowerCase();
            }
            case 'Pincode': {
                const pincode = stringValue.replace(/\D/g, '');
                if (pincode.length === 0) return null;
                if (pincode.length !== 6) {
                    throw new Error('must be exactly 6 digits');
                }
                return pincode;
            }
            case 'Gender': {
                const g = stringValue.toLowerCase().trim();
                if (g === 'm' || g === 'male') return 'Male';
                if (g === 'f' || g === 'female') return 'Female';
                if (g === 'o' || g === 'other') return 'Other';
                if (g === '') return null;
                throw new Error('must be Male, Female, or Other');
            }
            case 'Product Name':
            case 'Patient Name':
            case 'Supplier Name':
            case 'Invoice Number': {
                if (stringValue.length < 2) {
                    throw new Error('must be at least 2 characters');
                }
                return stringValue;
            }
            case 'Batch Number': {
                if (stringValue.length < 3) {
                    throw new Error('must be at least 3 characters');
                }
                return stringValue;
            }
            default:
                return stringValue;
        }
    }

    _parseDate(value) {
        if (value instanceof Date) return value;
        const text = String(value).trim().replace(/[.\-]/g, '/'); // Normalize separators to /

        // MM/YYYY -> last day of month
        const mmYyyyMatch = text.match(/^(\d{1,2})\/(\d{4})$/);
        if (mmYyyyMatch) {
            const month = parseInt(mmYyyyMatch[1]);
            const year = parseInt(mmYyyyMatch[2]);
            if (month < 1 || month > 12) throw new Error('Invalid month');
            return new Date(year, month, 0);
        }

        // DD/MM/YYYY
        const ddMmYyyyMatch = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (ddMmYyyyMatch) {
            const day = parseInt(ddMmYyyyMatch[1]);
            const month = parseInt(ddMmYyyyMatch[2]);
            const year = parseInt(ddMmYyyyMatch[3]);
            if (month < 1 || month > 12) throw new Error('Invalid month');
            return new Date(year, month - 1, day);
        }

        // YYYY/MM/DD (Normalized from YYYY-MM-DD)
        const yyyyMmDdMatch = text.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
        if (yyyyMmDdMatch) {
            const year = parseInt(yyyyMmDdMatch[1]);
            const month = parseInt(yyyyMmDdMatch[2]);
            const day = parseInt(yyyyMmDdMatch[3]);
            if (month < 1 || month > 12) throw new Error('Invalid month');
            return new Date(year, month - 1, day);
        }

        const timestamp = Date.parse(text);
        if (!isNaN(timestamp)) return new Date(timestamp);

        throw new Error(`Invalid date format '${value}'. Use DD/MM/YYYY or MM/YYYY.`);
    }
}

module.exports = new SmartImportService();
