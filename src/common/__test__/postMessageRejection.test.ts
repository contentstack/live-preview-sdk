import { describe, expect, it, vi } from "vitest";
import { PublicLogger } from "../../logger/logger";
import {
    ignoreHostNotReadyRejection,
    isNoAckRejection,
    isNotPinnedRejection,
} from "../postMessageRejection";

describe("postMessageRejection", () => {
    it("matches the no-ACK rejection string", () => {
        expect(
            isNoAckRejection(
                "contentstack-adv-post-message: The ACK was not received"
            )
        ).toBe(true);
        expect(isNoAckRejection(new Error("The ACK was not received"))).toBe(
            false
        );
        expect(isNoAckRejection({ code: "NO_ACK_RECEIVED" })).toBe(false);
    });

    it("matches the NOT_PINNED rejection string", () => {
        expect(
            isNotPinnedRejection(
                "contentstack-adv-post-message: The target window is not pinned yet"
            )
        ).toBe(true);
        expect(isNotPinnedRejection("something else")).toBe(false);
        expect(isNotPinnedRejection(undefined)).toBe(false);
    });

    it.each([
        ["no ACK", "contentstack-adv-post-message: The ACK was not received"],
        [
            "NOT_PINNED",
            "contentstack-adv-post-message: The target window is not pinned yet",
        ],
    ])("ignores a %s rejection without logging", (_name, rejection) => {
        const warn = vi
            .spyOn(PublicLogger, "warn")
            .mockImplementation(() => {});
        const error = vi
            .spyOn(PublicLogger, "error")
            .mockImplementation(() => {});

        ignoreHostNotReadyRejection(rejection);

        expect(warn).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
    });

    it("warns about any other rejection", () => {
        const warn = vi
            .spyOn(PublicLogger, "warn")
            .mockImplementation(() => {});
        const rejection = { code: "NO_REQUEST_LISTENER_FOUND" };

        ignoreHostNotReadyRejection(rejection);

        expect(warn).toHaveBeenCalledWith(
            "Failed to send post message",
            rejection
        );
    });
});
