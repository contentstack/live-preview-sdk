import { waitFor } from "@testing-library/preact";
import { VisualBuilder } from "../index";
import Config from "../../configManager/configManager";
import visualBuilderPostMessage from "../utils/visualBuilderPostMessage";
import { inIframe } from "../../common/inIframe";
import { PublicLogger } from "../../logger/logger";
import {
    NO_ACK_REJECTION,
    NOT_PINNED_REJECTION,
} from "../../__test__/notPinnedRejection";

vi.mock("../../common/inIframe", async () => {
    const actual = await vi.importActual<
        typeof import("../../common/inIframe")
    >("../../common/inIframe");
    return { ...actual, inIframe: vi.fn().mockReturnValue(false) };
});

const START_EDITING_SELECTOR = `[data-testid="vcms-start-editing-btn"]`;

function sentEvents(send: ReturnType<typeof vi.fn>) {
    return send.mock.calls.map(([name]) => name);
}

describe("Visual Builder init channel", () => {
    beforeEach(() => {
        Config.set("mode", 2);
        document.body.innerHTML = "";
    });

    afterEach(() => {
        vi.restoreAllMocks();
        Config.reset();
    });

    describe("outside an iframe", () => {
        test("does not send init and shows the start editing button without waiting for retries", async () => {
            vi.mocked(inIframe).mockReturnValue(false);
            const send = vi.spyOn(visualBuilderPostMessage!, "send");

            new VisualBuilder();

            await waitFor(() => {
                expect(
                    document.querySelector(START_EDITING_SELECTOR)
                ).toBeTruthy();
            });
            expect(sentEvents(send as any)).not.toContain("init");
        });
    });

    describe("inside an iframe", () => {
        beforeEach(() => {
            vi.mocked(inIframe).mockReturnValue(true);
        });

        test("sends the page context after the init reply when it was set before", async () => {
            Config.set("pageContext", {
                entryUid: "entry_uid_1",
                contentTypeUid: "page",
            });
            const send = vi
                .spyOn(visualBuilderPostMessage!, "send")
                .mockResolvedValue({} as any);
            vi.spyOn(visualBuilderPostMessage!, "on").mockImplementation(
                () => undefined as any
            );

            new VisualBuilder();

            await waitFor(() => {
                expect(sentEvents(send as any)).toContain("page-context");
            });
            const events = sentEvents(send as any);
            expect(events.indexOf("page-context")).toBeGreaterThan(
                events.indexOf("init")
            );
            expect(
                events.filter((name) => name === "page-context")
            ).toHaveLength(1);
            expect(
                send.mock.calls.find(([name]) => name === "page-context")![1]
            ).toEqual({ entryUid: "entry_uid_1", contentTypeUid: "page" });
        });

        test("does not send the page context after the init reply when it is unset", async () => {
            const send = vi
                .spyOn(visualBuilderPostMessage!, "send")
                .mockResolvedValue({} as any);
            vi.spyOn(visualBuilderPostMessage!, "on").mockImplementation(
                () => undefined as any
            );

            new VisualBuilder();

            await waitFor(() => {
                expect(sentEvents(send as any)).toContain(
                    "send-variant-and-locale"
                );
            });
            expect(sentEvents(send as any)).not.toContain("page-context");
        });

        test("logs a page context rejection that is not a host not ready rejection", async () => {
            Config.set("pageContext", {
                entryUid: "entry_uid_1",
                contentTypeUid: "page",
            });
            const error = vi
                .spyOn(PublicLogger, "error")
                .mockImplementation(() => {});
            vi.spyOn(visualBuilderPostMessage!, "send").mockImplementation(((
                name: string
            ) =>
                name === "page-context"
                    ? Promise.reject("boom")
                    : Promise.resolve({})) as any);
            vi.spyOn(visualBuilderPostMessage!, "on").mockImplementation(
                () => undefined as any
            );

            new VisualBuilder();

            await waitFor(() => {
                expect(error).toHaveBeenCalledWith(
                    "Failed to send page context to Visual Builder.",
                    "boom"
                );
            });
        });

        test.each([
            ["not pinned", NOT_PINNED_REJECTION],
            ["no ACK", NO_ACK_REJECTION],
        ])(
            "does not log a page context rejection when the host is not ready (%s)",
            async (_name, rejection) => {
                Config.set("pageContext", {
                    entryUid: "entry_uid_1",
                    contentTypeUid: "page",
                });
                const error = vi
                    .spyOn(PublicLogger, "error")
                    .mockImplementation(() => {});
                const send = vi
                    .spyOn(visualBuilderPostMessage!, "send")
                    .mockImplementation(((name: string) =>
                        name === "page-context"
                            ? Promise.reject(rejection)
                            : Promise.resolve({})) as any);
                vi.spyOn(visualBuilderPostMessage!, "on").mockImplementation(
                    () => undefined as any
                );

                new VisualBuilder();

                await waitFor(() => {
                    expect(sentEvents(send as any)).toContain("page-context");
                });
                await new Promise((resolve) => setTimeout(resolve, 0));
                expect(error).not.toHaveBeenCalled();
            }
        );

        test("does not log when init is never acknowledged", async () => {
            vi.useFakeTimers();
            try {
                const warn = vi
                    .spyOn(PublicLogger, "warn")
                    .mockImplementation(() => {});
                vi.spyOn(visualBuilderPostMessage!, "send").mockRejectedValue(
                    NO_ACK_REJECTION
                );

                new VisualBuilder();
                await vi.advanceTimersByTimeAsync(10000);

                expect(warn).not.toHaveBeenCalled();
            } finally {
                vi.useRealTimers();
            }
        });

        test("logs an error thrown while setting up after the init reply", async () => {
            const warn = vi
                .spyOn(PublicLogger, "warn")
                .mockImplementation(() => {});
            const failure = new Error("setup failed");
            vi.spyOn(visualBuilderPostMessage!, "send").mockResolvedValue(
                {} as any
            );
            vi.spyOn(visualBuilderPostMessage!, "on").mockImplementation(() => {
                throw failure;
            });

            new VisualBuilder();

            await waitFor(() => {
                expect(warn).toHaveBeenCalledWith(
                    "Failed to send post message",
                    failure
                );
            });
        });
    });
});
