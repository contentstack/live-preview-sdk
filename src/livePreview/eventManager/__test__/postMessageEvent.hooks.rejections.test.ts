/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    NO_ACK_REJECTION,
    NOT_PINNED_REJECTION,
} from "../../../__test__/notPinnedRejection";
import Config from "../../../configManager/configManager";
import { PublicLogger } from "../../../logger/logger";
import { ILivePreviewWindowType } from "../../../types/types";
import livePreviewPostMessage from "../livePreviewEventManager";
import { LIVE_PREVIEW_POST_MESSAGE_EVENTS } from "../livePreviewEventManager.constant";
import { sendInitializeLivePreviewPostMessageEvent } from "../postMessageEvent.hooks";

const NO_ACK = NO_ACK_REJECTION;
const NOT_PINNED = NOT_PINNED_REJECTION;

vi.mock("../livePreviewEventManager", () => ({
    default: { on: vi.fn(), send: vi.fn() },
}));

vi.mock("../../../configManager/configManager", () => ({
    default: { get: vi.fn(), set: vi.fn() },
    syncToStackSdk: vi.fn(),
}));

vi.mock("../../../logger/logger", () => ({
    PublicLogger: { error: vi.fn(), warn: vi.fn() },
}));

vi.mock("../../../timeline/compare/compare", () => ({
    handleWebCompare: vi.fn(),
}));

function sentTypes() {
    return vi
        .mocked(livePreviewPostMessage!.send)
        .mock.calls.map(([type]) => type);
}

describe("live preview init rejections", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.mocked(Config.get).mockReturnValue({ ssr: false, mode: 1 } as any);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
    });

    it("sends init again one second after a no-ACK rejection", async () => {
        vi.mocked(livePreviewPostMessage!.send)
            .mockRejectedValueOnce(NO_ACK)
            .mockResolvedValue({ windowType: ILivePreviewWindowType.PREVIEW });

        sendInitializeLivePreviewPostMessageEvent();
        await vi.advanceTimersByTimeAsync(999);
        expect(sentTypes()).toEqual([LIVE_PREVIEW_POST_MESSAGE_EVENTS.INIT]);
        await vi.advanceTimersByTimeAsync(1);

        expect(sentTypes()).toEqual([
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.INIT,
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.INIT,
        ]);
    });

    it("keeps the entry page poll silent when the send rejects with NOT_PINNED", async () => {
        vi.mocked(livePreviewPostMessage!.send).mockImplementation(
            (type: string) =>
                type === LIVE_PREVIEW_POST_MESSAGE_EVENTS.CHECK_ENTRY_PAGE
                    ? Promise.reject(NOT_PINNED)
                    : Promise.resolve({
                          windowType: ILivePreviewWindowType.PREVIEW,
                      })
        );

        sendInitializeLivePreviewPostMessageEvent();
        await vi.advanceTimersByTimeAsync(3100);

        expect(sentTypes()).toContain(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.CHECK_ENTRY_PAGE
        );
        expect(PublicLogger.error).not.toHaveBeenCalled();
        expect(PublicLogger.warn).not.toHaveBeenCalled();
    });
});
