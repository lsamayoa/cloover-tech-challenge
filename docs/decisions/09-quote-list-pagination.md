# Paginate personal and Admin quote lists
Status: resolved

## Question

How should My quotes and Admin quotes page through saved results while preserving ownership and Admin owner search?

## Answer

- Return ten quotes per page from the repository with a total count, ordered by creation time descending and ID descending to break ties. Keep the saved quote summary shape and add `pagination` metadata to both list API responses.
- Accept a positive integer `page` query parameter, defaulting to 1. Zod rejects invalid API page values with the existing HTTP 422 error shape; pages beyond the result set return an empty list. The rendered pages recover from an invalid URL page by showing page 1.
- Apply Admin's case-insensitive, literal owner name or email filter before quote pagination. Resolve matching owner IDs in the persistence adapter, page matching quotes in SQLite, and load public owner data only for the current page. Preserve `q` in page links; submitting a new search starts at page 1.
- Show a result range and previous/next navigation on desktop and mobile list screens. Use offset pagination for this local challenge; document its behavior when new quotes arrive between requests.

## Context

- The user requested pagination for both personal and Admin quote lists on 2026-11-30.
- This extends the resolved ownership, API, UI, and verification decisions without changing quote rules or persistence schema.
