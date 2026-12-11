import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import Config from "../../configManager/configManager";
import { VisualBuilder } from "..";
import {
    expectNoUnhandledRejection,
    rejectSendWithNotPinned,
} from "../../__test__/notPinnedRejection";
import visualBuilderPostMessage from "../utils/visualBuilderPostMessage";

vi.mock("../../common/inIframe", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../common/inIframe")>()),
    inIframe: () => true,
}));

vi.mock("../utils/visualBuilderPostMessage", () => ({
    __esModule: true,
    default: {
        send: vi.fn(),
        on: vi.fn(() => ({ unregister: vi.fn() })),
    },
}));

const NO_ACK = "contentstack-adv-post-message: The ACK was not received";

function initCalls() {
    return vi
        .mocked(visualBuilderPostMessage!.send)
        .mock.calls.filter(([type]) => type === "init");
}

describe("VisualBuilder init retry", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        Config.set("mode", 2);
        document.body.innerHTML = "";
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
    });

    test("sends init again one second after a no-ACK rejection", async () => {
        vi.mocked(visualBuilderPostMessage!.send)
            .mockRejectedValueOnce(NO_ACK)
            .mockResolvedValue({});

        const builder = new VisualBuilder();
        await vi.advanceTimersByTimeAsync(999);
        expect(initCalls()).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(1);

        expect(initCalls()).toHaveLength(2);
        builder.destroy();
    });

    test("does not retry init after another rejection", async () => {
        vi.mocked(visualBuilderPostMessage!.send).mockRejectedValue(
            new Error("closed")
        );

        const builder = new VisualBuilder();
        await vi.advanceTimersByTimeAsync(5000);

        expect(initCalls()).toHaveLength(1);
        builder.destroy();
    });

    test("handles a NOT_PINNED rejection of the variant and locale request", async () => {
        vi.mocked(visualBuilderPostMessage!.send).mockResolvedValue({});
        vi.useRealTimers();
        const { restore, rejected } = rejectSendWithNotPinned(
            visualBuilderPostMessage as any,
            "send-variant-and-locale"
        );

        const builder = new VisualBuilder();
        try {
            await expectNoUnhandledRejection(async () => {
                await new Promise((resolve) => setTimeout(resolve, 20));
            });
        } finally {
            restore();
        }

        expect(rejected).toEqual(["send-variant-and-locale"]);
        builder.destroy();
    });
});
