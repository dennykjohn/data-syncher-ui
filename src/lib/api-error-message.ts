/**
 * Extract a user-visible message from Django / axios error payloads.
 */
export function extractApiErrorMessage(
  error: unknown,
  defaultMsg = "Something went wrong. Please try again.",
): string {
  if (error && typeof error === "object") {
    const root = error as Record<string, unknown>;

    if (typeof root.message === "string" && root.message.trim()) {
      return root.message.trim();
    }

    if (typeof root.detail === "string" && root.detail.trim()) {
      return root.detail.trim();
    }

    if ("response" in root) {
      const response = (root.response as { data?: unknown } | undefined)?.data;
      if (typeof response === "string" && response.trim()) {
        return response.trim();
      }
      if (response && typeof response === "object") {
        const data = response as Record<string, unknown>;
        if (typeof data.message === "string" && data.message.trim()) {
          return data.message.trim();
        }
        if (typeof data.detail === "string" && data.detail.trim()) {
          return data.detail.trim();
        }
      }
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }

  return defaultMsg;
}
