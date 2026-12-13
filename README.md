# n8n-nodes-pospo

Community nodes for [Pospo](https://pospo.ai). This source release targets workspaces with the REST V2 pilot enabled. It does not imply n8n verification or availability on n8n Cloud.

## Installation

An administrator of a self-hosted n8n instance can build from source with Node.js 24, `npm ci` and `npm run build`. Follow [n8n's community node installation instructions](https://docs.n8n.io/integrations/community-nodes/installation/). Only use a published version after checking its provenance. Do not place any credential in a workflow export.

## Access and usage

Create a narrowly scoped automation key in Integrations → Developer API and store it with the matching immutable workspace ID in the Pospo API credential. Use separate credentials and workspaces for separate operators. Verify access and available channels first. The API key cannot approve content.

- List channels, check a text or image draft, save an external row and reopen the post. Use a stable row ID, increasing source version and the current draft version (0 on creation).
- Submit a specific version to another reviewer or schedule it when policy allows. Confirm the content and time first. A schedule is a real write. Never repeat a delivery when its outcome is unknown.
- Read a review, a delivery result, existing metrics, weekly openings or content plans. Copy a published target to a new private draft. No approval or publishing history is copied.
- The polling trigger starts at the current watermark and stores the next cursor per event type. Deduplicate by event ID. Re-read the underlying resource for the latest status. When a cursor expires, resync accessible resources before reactivating.

Use posts:read with the minimum required scopes. Add posts:write for private drafts, assets:read for media, posts:submit for review, posts:publish for scheduling, insights:read for metrics, events:read for polling and plans:read for plans. See the [API guide](https://pospo.ai/developer-resources/integrations.md). Availability and formats depend on the workspace and channel. Replace expired credentials in n8n.

For List Insights, keep the channel and the reporting interval fixed. Supply
the returned `nextCursor` as Page Cursor for each following page. Stop when
the response has no next cursor. Do not use a cursor from another connection.

## Development

Run `npm run build`, `npm test` and `npm run lint`. No live account is needed for the mock tests. Publishing uses GitHub Actions with npm trusted publishing. License MIT.
