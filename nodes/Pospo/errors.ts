import { NodeOperationError } from "n8n-workflow";
export function formatPospoError(error: unknown) {
  const object = (value: unknown): Record<string, unknown> =>
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const clean = (value: unknown) =>
    typeof value === "string"
      ? value
          .replace(/Bearer\s+[^\s"',;]+|pospo_[\w.-]+/gi, "[redacted]")
          .replace(
            /(api[-_ ]?key["']?\s*[:=]\s*["']?)[^\s"',;]+/gi,
            "$1[redacted]",
          )
          .trim()
      : "";
  const source = object(error);
  const cause = object(source.cause ?? source.errorResponse);
  const response = object(source.response ?? cause.response);
  const status = Number(
    source.statusCode ?? source.httpCode ?? response.status ?? cause.statusCode,
  );
  let body =
    response.data ??
    response.body ??
    source.error ??
    cause.error ??
    source.body ??
    cause.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      // Never display raw transport errors or non-JSON responses.
    }
  }
  const envelope = object(body);
  const detail = object(envelope.error ?? envelope);
  const code = clean(detail.code);
  const requestId = clean(
    detail.requestId ?? envelope.requestId ?? source.requestId,
  );
  const statusCode =
    Number.isInteger(status) && status >= 100 && status <= 599
      ? status
      : undefined;
  const reason =
    clean(detail.message) ||
    (error instanceof NodeOperationError
      ? clean(error.message)
      : "Check the connection, resource and current version before retrying");
  const message = [
    statusCode && `Pospo API ${statusCode}`,
    code && `(${code})`,
    reason,
    requestId && `[requestId: ${requestId}]`,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    message,
    ...(statusCode && { statusCode }),
    ...(code && { code }),
    ...(requestId && { requestId }),
  };
}
