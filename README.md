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

## Example workflow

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

Package 0.1.2 preserves saved version 1.1 mappings and the flat fields of saved node version 1 workflows. New Pospo action nodes use version 1.1. When manually rebuilding or upgrading a step, reselect the text, image or report filters under **Additional Fields** and verify the inputs before running it.

For local development, use Node.js 24 and run `npm ci`, `npm run build`, `npm test` and `npm run lint`. The tests use mock requests. Releases use GitHub Actions with npm trusted publishing.

## License

MIT.
