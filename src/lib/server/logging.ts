import "server-only";

export function logServerError(context: string, error: unknown) {
  const message = (error instanceof Error ? error.message : String(error))
    .replace(/(https?:\/\/)[^@\s]+@/gi, "$1[redacted]@")
    .replace(/(https?:\/\/[^\s?]+)\?[^\s]+/gi, "$1?[redacted]")
    .replace(
      /(api[_-]?key|token|secret|authorization)=([^&\s]+)/gi,
      "$1=[redacted]",
    )
    .slice(0, 500);

  console.error(
    JSON.stringify({
      level: "error",
      context,
      message,
      timestamp: new Date().toISOString(),
    }),
  );
}
