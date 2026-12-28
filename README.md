# n8n-nodes-pospo

Use [Pospo](https://pospo.ai) in [n8n](https://n8n.io) to save social posts, request a human review and track publishing results. These nodes require a workspace with REST V2 access. See the [n8n setup and troubleshooting guide](https://pospo.ai/docs/integrations/n8n).

## Installation

**n8n Cloud** — Ask an instance owner or admin to search for **Pospo** in the node panel and install the Verified Community Node under **More from the community** once.

**Self-hosted** — Follow the [community node installation guide](https://docs.n8n.io/integrations/community-nodes/installation/gui-install/) on a self-hosted n8n instance that allows community packages.

1. Sign in as the instance owner or an administrator. Open **Settings → Community nodes**.
2. Select **Install** and enter `n8n-nodes-pospo` as the npm package name.
3. Review the [package and its provenance](https://www.npmjs.com/package/n8n-nodes-pospo). If you accept the risks of installing community code, acknowledge the notice and click **Install**.
4. Open a workflow, add a step and search for **Pospo**. Choose **Pospo** for actions or **Pospo Trigger** for polling.

## Credentials

In Pospo, open **Integrations → Developer API** and create a key limited to your test channel. For the example below, select `posts:read`, `posts:write` and `posts:submit`. In n8n, create a **Pospo API** credential with your **API Key**. Starting with 0.1.2, **Workspace ID** is optional. Leave it blank to use the key’s workspace or copy it from **Integrations → n8n** to reject mismatches with 403. Keep secrets in credentials, outside workflow exports. Use separate credentials per operator and workspace. Replace expired keys in n8n.

Run **Check Access** and **List Channels** to verify the connection. Select a channel that supports the intended format. See the [Pospo API guide](https://pospo.ai/developer-resources/integrations.md) for workspace access and permissions.

For a trusted staging installation, set **Base URL** to its HTTPS API root including `/api/v1`. HTTP is limited to loopback tests. Keep the production default when using a production key.

For member access, select **OAuth2** on Pospo or Pospo Trigger. Register the n8n callback in Pospo, enter your client details and choose the smallest registered scope preset. Connect with PKCE, select the workspace and optionally pin its ID. Run **Check Access** before adding writes. Use the Events preset for polling.

## Version 2 quickstart

1. Save an inactive workflow with **Manual Trigger**. Choose **Post → Create Post**, select a text channel, enter text and leave **Action Mode** on **Draft**. Execute once and verify the returned draft in Pospo.
2. Select multiple channels for a common format, or supply **Destinations** as a JSON array such as `[{"channelId":"channel-id","format":"image_post","options":{"firstComment":"Details below"}}]`. Use **Channel → Get Options** to check supported settings. Use `platformOptions` only where supported, including required location IDs for Business Profile.
3. Select existing media or enter one public HTTPS URL per line. Set **Format** explicitly for an existing video (`video_post` or `reel`) or special formats. For MP4 or MOV links without an extension, use **Asset → Import URL** with **Video**, then map the ready asset ID. **Upload Binary** reads `data` by default and switches to multipart above 8 MiB. Allow `assets:write` for ingestion. Video polling defaults to 60 seconds when enabled. Use **Get Import Status** for pending jobs.
4. Run **Preflight** with the intended text, assets and destinations. **Submit** requests human review. **Queue** uses the shared posting plan. **Schedule** requires a time with a zone. Queue, schedule, immediate publish and batch scheduling require explicit confirmation and can cause real delivery. Batch items use unique `id` and `post` fields with delivery instructions inside each post.

**Additional Fields → Idempotency Key** overrides the automatic key. It stays stable for the same workflow, execution, node name and input index. Supply your own stable key across executions. Use **Upsert by Source Record** for a stable namespace, source row ID, source revision, current draft version and operation key.

Post, asset, review, delivery and post insights lists emit individual items. **Limit** defaults to 50. **Return All** follows available offsets or cursors until exhaustion, subject to API limits. **Suggest Times** returns `nextSuggestedTime` and `suggestedTimes` in UTC alongside the original response.

AI tools can read, preflight, create private drafts or submit new posts for human review, update drafts, copy and import URLs. Use a regular workflow for other writes. Only an independent reviewer can decide in Pospo.

## Saved version 1.1 workflow

### Save a text draft and submit it for review

Use a test workspace with a separate eligible reviewer. The second action sends a real review request. Approval can schedule the post for publication. Stop after step 3 if you only want a private draft.

1. Create and save a workflow with **Manual Trigger**. Connect a **Pospo** action, select the credential above and choose **Save Draft**.
2. Enter the following values. Substitute an authorized text channel for the sample channel and use a fresh row ID and keys for each new example.

   | Field                                | Example value                     |
   | ------------------------------------ | --------------------------------- |
   | Channel Name or ID                   | Editorial QA · telegram           |
   | Row ID                               | `R17`                             |
   | Row Version                          | `1`                               |
   | Current Draft Version                | `0`                               |
   | Additional Fields → Add Field → Text | Our spring reading list is ready. |
   | Operation Key                        | `newsletter-r17-v1-save`          |

3. Execute **Save Draft**. The node returns a workflow record and its private post. Here are selected fields from an illustrative output. Use the actual returned post ID and version in the next step.

   ```json
   {
     "id": "2372f531-e455-498c-997f-d5b7d662dcca",
     "sourceVersion": 1,
     "postId": "efdbe780-c770-4395-ac65-6035948cca34",
     "version": 1
   }
   ```

4. Connect another **Pospo** action directly after **Save Draft**. Select the same credential and choose **Submit for Review**. Map **Post ID** to `{{ $json.postId }}` and **Post Version** to `{{ $json.version }}` in expression mode. Set **Scheduled Time** to a fixed future date and time with a time zone, for example three days from today at 15:00 UTC. Set **Operation Key** to `newsletter-r17-v1-submit`.
5. Check the destination, content and time, then execute **Submit for Review**. The response identifies the review group. Example output with selected fields follows.

   ```json
   {
     "postId": "efdbe780-c770-4395-ac65-6035948cca34",
     "reviewGroupId": "ce95402c-a46c-4367-9cc0-970bf64cd0dc"
   }
   ```

Only the assigned reviewer can approve the submitted version. The API key cannot approve. Do not add a second scheduling step after approval. For an identical retry, keep the original operation key and all inputs, including the time. On an edit, keep the row ID, increase **Row Version**, use the latest **Current Draft Version** and choose a new operation key.

## Other operations

- Use **Preflight** to check text or an image before saving. **Read Post**, **Read Review** and **Get Delivery** retrieve current status. **Schedule Post** requires explicit confirmation and permission. Check the delivery result before retrying any uncertain outcome.
- **Copy to Draft** creates a private draft from a published target without copying approvals or publishing history. **Suggest Times** accepts an optional **Destination Format** ID to compare similar posts. **Suggest Times** and **List Plans** help plan the next post.
- **Get Insights** reads a target snapshot. For **List Insights**, keep the channel and reporting interval fixed under **Additional Fields**. Pass each returned `nextCursor` as **Page Cursor** until no cursor remains. Keep cursors within the same connection.
- **Pospo Trigger** starts at the current event watermark. Deduplicate by event ID and read the affected resource for its latest state. If a cursor expires, resync accessible resources before reactivating the trigger.

Grant extra scopes only as needed. Use `assets:read` for media, `posts:publish` for scheduling, `insights:read` for metrics, `events:read` for polling and `plans:read` for plans.

## Compatibility and development

Package 0.2.0 preserves saved version 1.1 mappings and the flat fields of saved node version 1 workflows. New Pospo actions use version 2. Keep saved node versions pinned to retain their field layout and output shape. Check mappings before manually replacing a step.

For local development, use Node.js 24 and run `npm ci`, `npm run build`, `npm test` and `npm run lint`. The tests use mock requests. Releases use GitHub Actions with npm trusted publishing.

## License

MIT.

## Version 0.3.0

**Pospo Webhook Trigger** complements polling. Use a public HTTPS production URL. Preserve raw bytes, keep clocks within five minutes and use durable downstream receipts in addition to the 500-event local history.

- **Managed Subscription** requires an authorized owner or admin with `posts:read events:read webhooks:manage`. Use member OAuth2 or an API key where subscription management is enabled. Supply channel IDs for channel events. Workspace-wide creation and connection events need unrestricted channel access and the corresponding creative or channel scope.
- Activate the workflow first. With the same grant, list `GET /webhook-subscriptions`, match the workflow and node instance, then send `POST /webhook-subscriptions/{id}/test` with the current `version` and a new idempotency key. The receiver acknowledges the signed probe with 204, checks the committed test version and confirms the subscription. Verify active status. On deactivation check revocation, especially if the workspace restricts sensitive actions.
- **Manual Signing Secret** needs no management grant in n8n. Have an administrator register the URL, enter the secret and complete confirmation in Pospo. Add the next secret during the 24-hour overlap and replace the old one after verification. Protect static data, execution history and backups. Password fields mask values in the editor. Remove them from workflow exports.

Read **Brand Kit** and **Insights → Get Channel Insights** with dedicated scopes. **AI Creative → Quote** takes creation JSON with `kind` and `input`. For **Start Creation**, map the unchanged JSON, quote ID and credits, set your maximum and explicitly confirm. This can spend credits. Use a stable idempotency key across retries. **Get Status** reads the result.

Use **Delivery → Reconcile Attempt** to inspect uncertain outcomes before confirming **Retry Attempt**. **Client Connect → Create Invite Link** returns a single-use link on creation. Restrict access to this output. Use **Get Invite** to check status. AI tools cannot invoke paid creation, delivery recovery or invitation creation.
