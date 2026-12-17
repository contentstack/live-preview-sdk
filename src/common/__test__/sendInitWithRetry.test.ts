import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_ACK_REJECTION } from "../../__test__/notPinnedRejection";
import { sendInitWithRetry } from "../sendInitWithRetry";

const NO_ACK = NO_ACK_REJECTION;

describe("sendInitWithRetry", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("resolves without retrying when the host answers", async () => {
        const send = vi.fn().mockResolvedValue({ ok: true });

        await expect(sendInitWithRetry(send)).resolves.toEqual({ ok: true });

        expect(send).toHaveBeenCalledTimes(1);
    });

    it("retries one second apart after a no-ACK rejection", async () => {
        const send = vi
            .fn()
            .mockRejectedValueOnce(NO_ACK)
            .mockResolvedValue({ ok: true });

        const result = sendInitWithRetry(send);
        await vi.advanceTimersByTimeAsync(999);
        expect(send).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);

        await expect(result).resolves.toEqual({ ok: true });
        expect(send).toHaveBeenCalledTimes(2);
    });

    it("gives up after five retries and rejects with the last rejection", async () => {
        const send = vi.fn().mockRejectedValue(NO_ACK);

        const result = sendInitWithRetry(send);
        const assertion = expect(result).rejects.toBe(NO_ACK);
        await vi.advanceTimersByTimeAsync(10000);

        await assertion;
        expect(send).toHaveBeenCalledTimes(6);
    });

    it("does not retry other rejections", async () => {
        const error = new Error("closed");
        const send = vi.fn().mockRejectedValue(error);

        await expect(sendInitWithRetry(send)).rejects.toBe(error);

        expect(send).toHaveBeenCalledTimes(1);
    });
});
