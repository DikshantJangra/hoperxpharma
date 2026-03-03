"use strict";
/**
 * SearchService - Medicine Search Operations
 *
 * Handles all search operations using Typesense for fast, fuzzy, and prefix-based searches.
 * Falls back to PostgreSQL search if Typesense is unavailable or returns no results.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchService = exports.SearchService = void 0;
const client_1 = require("../lib/typesense/client");
const { postgresSearchService } = require('./PostgresSearchService');

class SearchService {
    constructor() {
        this.collectionName = client_1.typesenseConfig.collectionName;
    }

    /**
     * Search for medicines with fuzzy matching and filters
     */
    async search(searchQuery) {
        const { query, filters = {}, limit = 20, offset = 0, boost = { name: 3, composition: 2, manufacturer: 1 }, } = searchQuery;

        // Try Typesense first
        try {
            // Build filter string
            const filterConditions = [];
            if (filters.manufacturer) {
                filterConditions.push(`manufacturerName:=${filters.manufacturer}`);
            }
            if (filters.schedule) {
                filterConditions.push(`schedule:=${filters.schedule}`);
            }
            if (filters.requiresPrescription !== undefined) {
                filterConditions.push(`requiresPrescription:=${filters.requiresPrescription}`);
            }
            if (filters.form) {
                filterConditions.push(`form:=${filters.form}`);
            }
            // Filter out discontinued medicines by default
            if (filters.discontinued === false || filters.discontinued === undefined) {
                filterConditions.push(`status:!=[DISCONTINUED]`);
            }

            const searchParams = {
                q: query,
                query_by: 'name,genericName,compositionText,manufacturerName,primaryBarcode',
                query_by_weights: `${boost.name},${boost.name},${boost.composition},${boost.manufacturer},2`,
                filter_by: filterConditions.length > 0 ? filterConditions.join(' && ') : undefined,
                per_page: limit,
                page: Math.floor(offset / limit) + 1,
                prefix: true,
                num_typos: 2,
                typo_tokens_threshold: 1,
            };

            const results = await client_1.typesenseClient
                .collections(this.collectionName)
                .documents()
                .search(searchParams);

            if (results.hits && results.hits.length > 0) {
                console.log(`[SearchService] Typesense found ${results.hits.length} results`);
                return results.hits.map((hit) => ({
                    ...hit.document,
                    score: hit.text_match_info?.score || 0,
                }));
            }

            console.log(`[SearchService] Typesense found 0 results for "${query}", falling back to PG`);
        } catch (error) {
            console.warn('[SearchService] Typesense search failed, falling back to PG:', error.message);
        }

        // Fallback to PostgreSQL
        return postgresSearchService.search(searchQuery);
    }

    /**
     * Autocomplete search with prefix matching
     */
    async autocomplete(prefix, options = {}) {
        const { limit = 10, filters = {} } = options;
        if (prefix.length < 2) {
            return { suggestions: [], count: 0 };
        }

        try {
            const result = await this.search({
                query: prefix,
                filters,
                limit,
                boost: { name: 5, composition: 2, manufacturer: 1 },
            });

            return {
                suggestions: result,
                count: result.length,
            };
        } catch (error) {
            console.warn('[SearchService] Autocomplete failed, falling back to PG:', error.message);
            return postgresSearchService.autocomplete(prefix, options);
        }
    }

    /**
     * Search by composition/salt
     */
    async searchByComposition(salt) {
        try {
            const searchParams = {
                q: salt,
                query_by: 'compositionText',
                filter_by: 'status:!=[DISCONTINUED]',
                per_page: 20,
                prefix: false,
                num_typos: 1,
            };

            const results = await client_1.typesenseClient
                .collections(this.collectionName)
                .documents()
                .search(searchParams);

            if (results.hits && results.hits.length > 0) {
                return results.hits.map((hit) => ({
                    ...hit.document,
                    score: hit.text_match_info?.score || 0,
                }));
            }
        } catch (error) {
            console.warn('[SearchService] Composition search failed, falling back to PG:', error.message);
        }

        return postgresSearchService.searchByComposition(salt);
    }

    /**
     * Search by manufacturer
     */
    async searchByManufacturer(manufacturer) {
        return this.search({
            query: manufacturer,
            filters: { discontinued: false },
            limit: 20,
            boost: { name: 1, composition: 1, manufacturer: 5 },
        });
    }

    /**
     * Get index statistics
     */
    async getIndexStats() {
        try {
            const collection = await client_1.typesenseClient
                .collections(this.collectionName)
                .retrieve();
            return {
                name: collection.name,
                numDocuments: collection.num_documents,
                totalDocuments: collection.num_documents,
                createdAt: collection.created_at,
            };
        } catch (error) {
            console.warn('[SearchService] Failed to get Typesense stats, falling back to PG:', error.message);
            return postgresSearchService.getIndexStats();
        }
    }
}
exports.SearchService = SearchService;
// Export singleton instance
exports.searchService = new SearchService();
