
const fs = require('fs');

function parsePrisma(content) {
    const models = {};
    let currentModel = null;

    content.split('\n').forEach(line => {
        const modelMatch = line.match(/^model\s+(\w+)\s+\{/);
        if (modelMatch) {
            currentModel = modelMatch[1];
            models[currentModel] = new Set();
            return;
        }

        if (line.match(/^\}/)) {
            currentModel = null;
            return;
        }

        if (currentModel) {
            const fieldMatch = line.match(/^\s+(\w+)\s+/);
            if (fieldMatch) {
                models[currentModel].add(fieldMatch[1]);
            }
        }
    });

    return models;
}

function parseEnums(content) {
    const enums = {};
    let currentEnum = null;

    content.split('\n').forEach(line => {
        const enumMatch = line.match(/^enum\s+(\w+)\s+\{/);
        if (enumMatch) {
            currentEnum = enumMatch[1];
            enums[currentEnum] = new Set();
            return;
        }

        if (line.match(/^\}/)) {
            currentEnum = null;
            return;
        }

        if (currentEnum) {
            const valueMatch = line.match(/^\s+(\w+)/);
            if (valueMatch) {
                enums[currentEnum].add(valueMatch[1]);
            }
        }
    });

    return enums;
}

const proposedSchema = fs.readFileSync('prisma/schema.prisma.before_research_pull.bak', 'utf8');
const mainSchema = fs.readFileSync('prisma/schema.prisma', 'utf8');

const mainModels = parsePrisma(mainSchema);
const proposedModels = parsePrisma(proposedSchema);
const mainEnums = parseEnums(mainSchema);
const proposedEnums = parseEnums(proposedSchema);

console.log('--- Missing Fields in prisma/schema.prisma ---');
for (const [model, fields] of Object.entries(proposedModels)) {
    if (!mainModels[model]) {
        console.log(`Model ${model} is entirely missing`);
        continue;
    }

    for (const field of fields) {
        if (!mainModels[model].has(field)) {
            console.log(`Model ${model}: missing field ${field}`);
        }
    }
}

console.log('\n--- Missing Enums/Values ---');
for (const [enumName, values] of Object.entries(proposedEnums)) {
    if (!mainEnums[enumName]) {
        console.log(`Enum ${enumName} is entirely missing`);
        continue;
    }

    for (const value of values) {
        if (!mainEnums[enumName].has(value)) {
            console.log(`Enum ${enumName}: missing value ${value}`);
        }
    }
}
