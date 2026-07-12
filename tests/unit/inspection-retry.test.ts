import { afterEach, describe, expect, it, vi } from "vitest";

import {
  B20_INITIALIZATION_PENDING_MESSAGE,
  withB20InitializationRetry,
} from "@/lib/b20/inspection-retry";

describe("B20 initialization retry", () => {
  afterEach(() => vi.useRealTimers());

  it("retries an initialization race at increasing intervals", async () => {
    vi.useFakeTimers();
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error(B20_INITIALIZATION_PENDING_MESSAGE))
      .mockRejectedValueOnce(new Error(B20_INITIALIZATION_PENDING_MESSAGE))
      .mockResolvedValue("ready");

    const result = withB20InitializationRetry(operation, {
      attempts: 6,
      baseDelayMs: 100,
    });

    await vi.advanceTimersByTimeAsync(300);
    await expect(result).resolves.toBe("ready");
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it("does not hide unrelated inspection failures", async () => {
    const operation = vi.fn<() => Promise<string>>().mockRejectedValue(
      new Error("RPC authorization failed."),
    );

    await expect(
      withB20InitializationRetry(operation, { attempts: 6, baseDelayMs: 0 }),
    ).rejects.toThrow("RPC authorization failed.");
    expect(operation).toHaveBeenCalledTimes(1);
  });
});
