import {
    NO_ACK_REJECTION,
    NOT_PINNED_REJECTION,
    expectNoUnhandledRejection,
    rejectSendWithNotPinned,
} from "../../__test__/notPinnedRejection";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PublicLogger } from "../../logger/logger";
import livePreviewPostMessage from "../eventManager/livePreviewEventManager";
import { LIVE_PREVIEW_POST_MESSAGE_EVENTS } from "../eventManager/livePreviewEventManager.constant";
import { handlePageTraversal } from "../onPageTraversal";

vi.mock("../eventManager/livePreviewEventManager", () => ({
    default: { send: vi.fn() },
}));

describe("handlePageTraversal", () => {
    afterEach(() => {
        vi.clearAllMocks();
        document.body.innerHTML = "";
    });

    function pageHideOnLink() {
        const link = document.createElement("a");
        link.href = "https://example.com/next";
        document.body.appendChild(link);
        link.focus();
        window.dispatchEvent(new Event("pagehide"));
    }

    it("sends the target URL of the focused link", () => {
        vi.mocked(livePreviewPostMessage!.send).mockResolvedValue(undefined);
        handlePageTraversal();

        pageHideOnLink();

        expect(livePreviewPostMessage!.send).toHaveBeenCalledWith(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.URL_CHANGE,
            { targetURL: "https://example.com/next" }
        );
    });

    it("handles a NOT_PINNED rejection of the url-change send", async () => {
        const { restore, rejected } = rejectSendWithNotPinned(
            livePreviewPostMessage as any
        );
        handlePageTraversal();

        try {
            await expectNoUnhandledRejection(() => {
                pageHideOnLink();
            });
        } finally {
            restore();
        }

        expect(rejected).toContain(LIVE_PREVIEW_POST_MESSAGE_EVENTS.URL_CHANGE);
    });

    it.each([
        ["not pinned", NOT_PINNED_REJECTION],
        ["no ACK", NO_ACK_REJECTION],
    ])(
        "does not log a %s rejection of the url-change send",
        async (_name, rejection) => {
            const warn = vi
                .spyOn(PublicLogger, "warn")
                .mockImplementation(() => {});
            vi.mocked(livePreviewPostMessage!.send).mockRejectedValue(
                rejection
            );
            handlePageTraversal();

            pageHideOnLink();
            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(warn).not.toHaveBeenCalled();
        }
    );

    it("logs any other rejection of the url-change send", async () => {
        const warn = vi
            .spyOn(PublicLogger, "warn")
            .mockImplementation(() => {});
        const failure = new Error("closed");
        vi.mocked(livePreviewPostMessage!.send).mockRejectedValue(failure);
        handlePageTraversal();

        pageHideOnLink();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(warn).toHaveBeenCalledWith(
            "Failed to send post message",
            failure
        );
    });
});
