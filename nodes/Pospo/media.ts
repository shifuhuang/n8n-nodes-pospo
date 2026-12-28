import {
  sleep,
  NodeOperationError,
  type IDataObject,
  type IExecuteFunctions,
} from "n8n-workflow";
import type { RequestPospo } from "./transport";

export async function uploadBinary(
  ctx: IExecuteFunctions,
  i: number,
  request: RequestPospo,
  key: string,
) {
  const name = String(ctx.getNodeParameter("binaryPropertyName", i, "data"));
  const binary = ctx.helpers.assertBinaryData(i, name);
  const bytes = await ctx.helpers.getBinaryDataBuffer(i, name);
  const option = ctx.getNodeParameter("uploadMode", i, "auto");
  const mode =
    option === "auto"
      ? bytes.length > 8 * 1024 * 1024
        ? "multipart"
        : "direct"
      : option;
  const upload = await request("assets/uploads", {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: {
      filename: String(
        ctx.getNodeParameter("filename", i, "") || binary.fileName || "upload",
      ),
      contentType: binary.mimeType,
      byteSize: bytes.length,
      mode: String(mode),
    },
  });
  const path = "assets/uploads/" + encodeURIComponent(upload.intentId);
  async function put(url: string, headers: IDataObject, body: Buffer) {
    const storage = new URL(url);
    if (
      storage.protocol !== "https:" ||
      storage.username ||
      storage.password ||
      Object.keys(headers).some((h) => h.toLowerCase() === "authorization")
    )
      throw new NodeOperationError(
        ctx.getNode(),
        "Unexpected storage URL or authorization header",
      );
    try {
      return await ctx.helpers.httpRequest({
        method: "PUT",
        url,
        headers,
        body,
        returnFullResponse: true,
        disableFollowRedirect: true,
      });
    } catch {
      throw new NodeOperationError(
        ctx.getNode(),
        "Storage upload failed. Check the file and upload expiry.",
      );
    }
  }
  if (upload.mode === "multipart") {
    const tags = new Map<number, string>();
    let offset = 0;
    for (const { partNumber, start, size } of upload.parts) {
      if (
        start !== offset ||
        size <= 0 ||
        start + size > bytes.length ||
        tags.has(partNumber)
      )
        throw new NodeOperationError(ctx.getNode(), "Invalid upload ranges");
      const signed = await request(path + "/parts", {
        method: "POST",
        body: { partNumber },
      });
      if (
        signed.partNumber !== partNumber ||
        signed.start !== start ||
        signed.size !== size
      )
        throw new NodeOperationError(
          ctx.getNode(),
          "Signed upload range does not match the planned part",
        );
      const result = await put(
        signed.url,
        signed.requiredHeaders,
        bytes.subarray(start, start + size),
      );
      const tag = result.headers?.etag ?? result.headers?.ETag;
      if (!tag)
        throw new NodeOperationError(ctx.getNode(), "Missing storage ETag");
      tags.set(partNumber, tag);
      offset += size;
    }
    if (offset !== bytes.length)
      throw new NodeOperationError(
        ctx.getNode(),
        "Incomplete multipart upload",
      );
  } else await put(upload.uploadUrl, upload.requiredHeaders, bytes);
  // Pospo retrieves the authoritative part list from storage.
  const asset = await request(path + "/complete", { method: "POST" });
  return { ...asset, assetId: asset.id };
}

export async function importUrl(
  ctx: IExecuteFunctions,
  request: RequestPospo,
  url: string,
  kind: string,
  key: string,
  wait: boolean,
  maxWait: number,
) {
  const video =
    kind === "video" || (kind === "auto" && /\.(mp4|mov)(?:[?#]|$)/i.test(url));
  let data = await request("assets/import", {
    method: "POST",
    body: video ? { url, mode: "async" } : { url },
    headers: { "Idempotency-Key": key },
  });
  if (!video) return { ...data, assetId: data.id };
  if (!wait) return data;
  const deadline = Date.now() + 1000 * Math.min(600, Math.max(1, maxWait));
  const path = "assets/imports/" + encodeURIComponent(data.id);
  while (data.status === "queued" || data.status === "processing") {
    const remaining = deadline - Date.now();
    if (!(remaining > 0))
      throw new NodeOperationError(
        ctx.getNode(),
        "Import timed out. Check the import status before retrying.",
      );
    data = await request(path, { method: "GET", timeout: remaining });
    if (data.status === "queued" || data.status === "processing")
      await sleep(Math.min(2000, Math.max(0, deadline - Date.now())));
  }
  if (data.status !== "ready" || !data.assetId)
    throw new NodeOperationError(
      ctx.getNode(),
      "Video import failed. Check the import status.",
    );
  return data;
}
