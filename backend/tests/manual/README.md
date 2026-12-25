# Manual diagnostics

These scripts exercise specific API and PDF flows against locally configured data. Run them from the repository root with `node backend/tests/manual/test_api.js` or `node backend/tests/manual/test_pdf.js`. They are not automated Jest or Playwright tests and may require local backend credentials and records.

- `test_api.js` calls a GRN PDF API route for a hard-coded record ID.
- `test_pdf.js` invokes the backend GRN PDF service for a hard-coded record ID.
