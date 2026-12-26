// server/src/feeds/result.js
// Standard structured feed result envelope with backward-compatible Array ergonomics.

/**
 * Creates a standard feed result envelope:
 *   { items, status: "ok" | "partial" | "failed", failedPartitions, errors }
 *
 * The returned value is also an Array instance containing `items` with the envelope
 * metadata attached as non-enumerable properties, preserving compatibility with
 * direct array callers while enabling structured status and partition handling.
 */
export function createFeedResult(items = [], { status = "ok", failedPartitions = [], errors = [] } = {}) {
  const safeItems = Array.isArray(items) ? items : [];
  const normalizedFailed = Array.from(new Set((failedPartitions || []).filter(Boolean).map(String)));
  const normalizedErrors = (errors || []).filter(Boolean).map(String);

  let normalizedStatus = status;
  if (normalizedStatus !== "ok" && normalizedStatus !== "partial" && normalizedStatus !== "failed") {
    normalizedStatus = normalizedFailed.length > 0 || normalizedErrors.length > 0 ? "partial" : "ok";
  }

  const envelope = [...safeItems];
  Object.defineProperties(envelope, {
    items: { value: safeItems, enumerable: false, configurable: true },
    status: { value: normalizedStatus, enumerable: false, configurable: true },
    failedPartitions: { value: normalizedFailed, enumerable: false, configurable: true },
    errors: { value: normalizedErrors, enumerable: false, configurable: true },
    isFeedResultEnvelope: { value: true, enumerable: false, configurable: true }
  });
  return envelope;
}

/**
 * Returns true if `value` is a structured feed result envelope.
 */
export function isFeedResultEnvelope(value) {
  return Boolean(
    value &&
      typeof value === "object" &&
      (value.isFeedResultEnvelope === true ||
        (typeof value.status === "string" &&
          (value.status === "ok" || value.status === "partial" || value.status === "failed") &&
          Array.isArray(value.items)))
  );
}

/**
 * Summarizes a multi-partition feed execution into a standard feed result envelope.
 */
export function summarizePartitionedResult(
  items = [],
  { succeededCount = 0, failedPartitions = [], errors = [] } = {}
) {
  const normalizedFailed = Array.from(new Set((failedPartitions || []).filter(Boolean).map(String)));
  const normalizedErrors = (errors || []).filter(Boolean).map(String);
  let status = "ok";
  if (normalizedFailed.length > 0 || normalizedErrors.length > 0) {
    status = succeededCount > 0 ? "partial" : "failed";
  }
  return createFeedResult(items, {
    status,
    failedPartitions: normalizedFailed,
    errors: normalizedErrors
  });
}
