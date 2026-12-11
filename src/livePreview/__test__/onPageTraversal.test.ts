import {
    expectNoUnhandledRejection,
    rejectSendWithNotPinned,
} from "../../__test__/notPinnedRejection";
import { afterEach, describe, expect, it, vi } from "vitest";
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
});
