-- License Lookup Demo: Massachusetts turned off on 2026-12-04.
-- The BORIM search service started answering 403 at its firewall to automated requests
-- (see tests/adapter-ma-borim.md). The adapter workflow is kept; flip live back to true if access returns.

update public.states
set live = false,
    notes = 'Turned off 2026-12-04: the board''s search service started refusing automated requests (403 at its firewall). The public Find My Doctor page still works in a browser. The adapter is kept in case automated access returns.'
where code = 'MA';
