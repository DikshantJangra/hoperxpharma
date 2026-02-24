const prisma = require('../../db/prisma');
const logger = require('../../config/logger');
const { z } = require('zod');

// Schema for creating relation
const relationSchema = z.object({
    relatedPatientId: z.string().min(1, "Related patient ID is required"),
    relationType: z.string().min(1, "Relation type is required"), // e.g., "FAMILY", "PARENT"
});

class PatientRelationController {
    // Add a connection (link two patients)
    async addRelation(req, res) {
        try {
            const { id } = req.params; // Patient A
            const { relatedPatientId, relationType } = relationSchema.parse(req.body);

            // Prevent self-linking
            if (id === relatedPatientId) {
                return res.status(400).json({ success: false, message: "Cannot link patient to themselves" });
            }

            // Check if patients exist
            const [patientA, patientB] = await Promise.all([
                prisma.patient.findUnique({ where: { id } }),
                prisma.patient.findUnique({ where: { id: relatedPatientId } })
            ]);

            if (!patientA || !patientB) {
                return res.status(404).json({ success: false, message: "One or both patients not found" });
            }

            // Check if relationship exists in EITHER direction
            const existingRelation = await prisma.patientRelation.findFirst({
                where: {
                    OR: [
                        { patientId: id, relatedPatientId: relatedPatientId },
                        { patientId: relatedPatientId, relatedPatientId: id }
                    ]
                }
            });

            let relation;
            if (existingRelation) {
                // Update the existing one
                relation = await prisma.patientRelation.update({
                    where: { id: existingRelation.id },
                    data: { relationType },
                    include: {
                        patient: { select: { id: true, firstName: true, lastName: true, phoneNumber: true } },
                        relatedPatient: { select: { id: true, firstName: true, lastName: true, phoneNumber: true } }
                    }
                });
            } else {
                // Create new one
                relation = await prisma.patientRelation.create({
                    data: {
                        patientId: id,
                        relatedPatientId,
                        relationType,
                    },
                    include: {
                        relatedPatient: {
                            select: { id: true, firstName: true, lastName: true, phoneNumber: true }
                        }
                    }
                });
            }

            res.status(existingRelation ? 200 : 201).json({ success: true, data: relation, message: "Relation updated successfully" });
        } catch (error) {
            logger.error('Add Relation Error:', error);
            if (error instanceof z.ZodError) {
                return res.status(400).json({ success: false, errors: error.errors });
            }
            res.status(500).json({ success: false, message: "Internal server error" });
        }
    }

    // Get connections for a patient (Bidirectional)
    async getRelations(req, res) {
        try {
            const { id } = req.params;

            // FETCH both "outgoing" and "incoming" relations to ensure family matches appear both ways.
            const relations = await prisma.patientRelation.findMany({
                where: {
                    OR: [
                        { patientId: id },
                        { relatedPatientId: id }
                    ]
                },
                include: {
                    patient: {
                        select: { id: true, firstName: true, lastName: true, phoneNumber: true, email: true }
                    },
                    relatedPatient: {
                        select: { id: true, firstName: true, lastName: true, phoneNumber: true, email: true }
                    }
                }
            });

            // Normalize structure: always return the "other" person as the connection
            // Deduplicate to handle potential bidirectional double-entries in database
            const connectionsMap = new Map();

            relations.forEach(r => {
                const targetPatient = r.patientId === id ? r.relatedPatient : r.patient;
                if (!connectionsMap.has(targetPatient.id)) {
                    connectionsMap.set(targetPatient.id, {
                        ...targetPatient,
                        relationType: r.relationType,
                        direction: r.patientId === id ? 'OUT' : 'IN'
                    });
                }
            });

            const connections = Array.from(connectionsMap.values());

            res.json({ success: true, data: connections });
        } catch (error) {
            logger.error('Get Relations Error:', error);
            res.status(500).json({ success: false, message: "Internal server error" });
        }
    }

    // Update relation type
    async updateRelation(req, res) {
        try {
            const { id, relatedPatientId } = req.params;
            const { relationType } = z.object({ relationType: z.string() }).parse(req.body);

            const updated = await prisma.patientRelation.update({
                where: {
                    patientId_relatedPatientId: {
                        patientId: id,
                        relatedPatientId: relatedPatientId
                    }
                },
                data: { relationType }
            });

            res.json({ success: true, data: updated, message: "Relation updated" });
        } catch (error) {
            logger.error('Update Relation Error:', error);
            if (error.code === 'P2025') {
                return res.status(404).json({ success: false, message: "Relation not found" });
            }
            res.status(500).json({ success: false, message: "Internal server error" });
        }
    }

    // Remove connection
    async removeRelation(req, res) {
        try {
            const { id, relatedPatientId } = req.params;

            // We need to find the relation ID first or deleteMany based on composite key
            // Since we don't have the relation PK in params usually, deleting by composite is safer

            const deleted = await prisma.patientRelation.deleteMany({
                where: {
                    OR: [
                        { patientId: id, relatedPatientId: relatedPatientId },
                        { patientId: relatedPatientId, relatedPatientId: id } // Remove bidirectional if it exists? Or just specific link?
                    ]
                }
            });

            if (deleted.count === 0) {
                return res.status(404).json({ success: false, message: "Relation not found" });
            }

            res.json({ success: true, message: "Connection removed" });
        } catch (error) {
            logger.error('Remove Relation Error:', error);
            res.status(500).json({ success: false, message: "Internal server error" });
        }
    }
}

module.exports = new PatientRelationController();
