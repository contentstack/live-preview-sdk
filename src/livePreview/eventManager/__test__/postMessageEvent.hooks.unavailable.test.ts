/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi } from "vitest";
import { sendInitWithRetry } from "../../../common/sendInitWithRetry";
import Config from "../../../configManager/configManager";
import { handleWebCompare } from "../../../timeline/compare/compare";
import { sendInitializeLivePreviewPostMessageEvent } from "../postMessageEvent.hooks";

vi.mock("../livePreviewEventManager", () => ({ default: undefined }));

vi.mock("../../../common/sendInitWithRetry", () => ({
    sendInitWithRetry: vi.fn(),
}));

vi.mock("../../../configManager/configManager", () => ({
    default: { get: vi.fn(), set: vi.fn() },
    syncToStackSdk: vi.fn(),
}));

vi.mock("../../../timeline/compare/compare", () => ({
    handleWebCompare: vi.fn(),
}));

describe("sendInitializeLivePreviewPostMessageEvent without a post message manager", () => {
    it("returns without sending init or starting the entry page poll", () => {
        vi.useFakeTimers();
        vi.mocked(Config.get).mockReturnValue({ ssr: false, mode: 1 } as any);
        const setIntervalSpy = vi.spyOn(globalThis, "setInterval");

        expect(() => sendInitializeLivePreviewPostMessageEvent()).not.toThrow();

        expect(sendInitWithRetry).not.toHaveBeenCalled();
        expect(setIntervalSpy).not.toHaveBeenCalled();
        expect(handleWebCompare).not.toHaveBeenCalled();
        vi.useRealTimers();
    });
});
