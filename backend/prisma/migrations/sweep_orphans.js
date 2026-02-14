// Auto-discovers ALL FK relationships from the Prisma schema and cleans orphans
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function main() {
    // Parse schema to extract all FK relationships
    const schema = fs.readFileSync(
        path.join(__dirname, '../schema.prisma'), 'utf8'
    );

    const fks = [];
    let currentModel = null;
    let currentTableName = null;

    for (const line of schema.split('\n')) {
        const modelMatch = line.match(/^model\s+(\w+)/);
        if (modelMatch) {
            currentModel = modelMatch[1];
            currentTableName = currentModel; // default
        }

        const mapMatch = line.match(/@@map\("([^"]+)"\)/);
        if (mapMatch && currentModel) {
            currentTableName = mapMatch[1];
        }

        // Match @relation(fields: [colName], references: [id])
        const relMatch = line.match(
            /(\w+)\s+\w+\??\s+@relation\([^)]*fields:\s*\[(\w+)\][^)]*references:\s*\[(\w+)\]/
        );
        if (relMatch && currentModel) {
            const [, , fkCol, refCol] = relMatch;
            // Find the referenced model type
            const typeMatch = line.match(/^\s*\w+\s+(\w+)\??/);
            if (typeMatch) {
                const refModel = typeMatch[1];
                // Resolve refModel's table name
                let refTable = refModel;
                const refMapRegex = new RegExp(
                    `model\\s+${refModel}\\s*\\{[\\s\\S]*?@@map\\("([^"]+)"\\)`,
                    'm'
                );
                const refMapMatch = schema.match(refMapRegex);
                if (refMapMatch) refTable = refMapMatch[1];

                const isOptional = line.includes(refModel + '?');

                fks.push({
                    table: currentTableName,
                    column: fkCol,
                    refTable: refTable,
                    refColumn: refCol,
                    optional: isOptional,
                });
            }
        }

        if (line.trim() === '}') {
            currentModel = null;
            currentTableName = null;
        }
    }

    console.log(`Found ${fks.length} FK relationships\n`);

    // Run iterative cleanup: deepest children first
    // Multiple passes to handle cascading
    let totalCleaned = 0;
    for (let pass = 1; pass <= 5; pass++) {
        let passCleaned = 0;
        console.log(`--- Pass ${pass} ---`);
        for (const fk of fks) {
            try {
                const countQ = fk.optional
                    ? `SELECT COUNT(*)::int AS c FROM "${fk.table}" WHERE "${fk.column}" IS NOT NULL AND "${fk.column}" NOT IN (SELECT "${fk.refColumn}" FROM "${fk.refTable}")`
                    : `SELECT COUNT(*)::int AS c FROM "${fk.table}" WHERE "${fk.column}" NOT IN (SELECT "${fk.refColumn}" FROM "${fk.refTable}")`;

                const [r] = await p.$queryRawUnsafe(countQ);
                if (r.c > 0) {
                    if (fk.optional) {
                        // NULL out optional FK references
                        const updateQ = `UPDATE "${fk.table}" SET "${fk.column}" = NULL WHERE "${fk.column}" IS NOT NULL AND "${fk.column}" NOT IN (SELECT "${fk.refColumn}" FROM "${fk.refTable}")`;
                        const d = await p.$executeRawUnsafe(updateQ);
                        console.log(`  NULL'd ${fk.table}.${fk.column} → ${fk.refTable}: ${d}`);
                        passCleaned += d;
                    } else {
                        // Delete required FK orphans
                        const delQ = `DELETE FROM "${fk.table}" WHERE "${fk.column}" NOT IN (SELECT "${fk.refColumn}" FROM "${fk.refTable}")`;
                        const d = await p.$executeRawUnsafe(delQ);
                        console.log(`  DEL'd ${fk.table}.${fk.column} → ${fk.refTable}: ${d}`);
                        passCleaned += d;
                    }
                }
            } catch (e) {
                // Table/column might not exist yet, skip
            }
        }
        totalCleaned += passCleaned;
        console.log(`  Pass ${pass} cleaned: ${passCleaned}`);
        if (passCleaned === 0) break;
    }

    console.log(`\nTotal cleaned across all passes: ${totalCleaned}`);
    await p.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
