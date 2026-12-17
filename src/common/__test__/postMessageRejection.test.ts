/**
 * @vitest-environment jsdom
 */
import { EventManager } from "@contentstack/advanced-post-message";
import { describe, expect, it, vi } from "vitest";
import {
    NO_ACK_REJECTION,
    NOT_PINNED_REJECTION,
} from "../../__test__/notPinnedRejection";
import { PublicLogger } from "../../logger/logger";
import {
    ignoreHostNotReadyRejection,
    isNoAckRejection,
    isNotPinnedRejection,
} from "../postMessageRejection";

describe("postMessageRejection", () => {
    it("recognises the rejection of a client send before the pin", async () => {
        const manager = new EventManager("rejection-channel", {
            target: window,
            suppressErrors: true,
            pin: { mode: "client", on: "init" },
        });

        const rejection = await manager.send("later", {}).then(
            () => undefined,
            (error) => error
        );

        expect(isNotPinnedRejection(rejection)).toBe(true);
        expect(isNoAckRejection(rejection)).toBe(false);
        manager.destroy();
    });

    it("matches the no-ACK rejection string", () => {
        expect(isNoAckRejection(NO_ACK_REJECTION)).toBe(true);
        expect(isNoAckRejection(new Error("The ACK was not received"))).toBe(
            false
        );
        expect(isNoAckRejection({ code: "NO_ACK_RECEIVED" })).toBe(false);
    });

    it("matches the NOT_PINNED rejection string", () => {
        expect(isNotPinnedRejection(NOT_PINNED_REJECTION)).toBe(true);
        expect(isNotPinnedRejection("something else")).toBe(false);
        expect(isNotPinnedRejection(undefined)).toBe(false);
    });

    it.each([
        ["no ACK", NO_ACK_REJECTION],
        ["NOT_PINNED", NOT_PINNED_REJECTION],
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
