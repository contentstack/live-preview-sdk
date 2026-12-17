/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOT_PINNED_REJECTION } from "../../../__test__/notPinnedRejection";

const APP_ORIGIN = "https://app.example.com";
const NOT_PINNED = NOT_PINNED_REJECTION;

type Managers = {
    livePreview: any;
    visualBuilder: any;
    timeline: any;
};

function createHost(): Window {
    const frame = document.createElement("iframe");
    document.body.appendChild(frame);
    const host = frame.contentWindow as Window;
    vi.spyOn(host, "postMessage").mockImplementation(() => {});
    return host;
}

function setTarget(key: "parent" | "opener", host: Window) {
    Object.defineProperty(window, key, { configurable: true, value: host });
}

async function loadManagers(): Promise<Managers> {
    vi.resetModules();
    const [livePreview, visualBuilder, timeline] = await Promise.all([
        import("../livePreviewEventManager"),
        import("../../../visualBuilder/utils/visualBuilderPostMessage"),
        import("../../../timeline/timelinePostMessage/timelinePostMessage"),
    ]);
    return {
        livePreview: livePreview.default,
        visualBuilder: visualBuilder.default,
        timeline: timeline.default,
    };
}

function posted(host: Window) {
    return (host.postMessage as ReturnType<typeof vi.fn>).mock.calls.map(
        ([message, origin]) => ({ message, origin })
    );
}

function reply(host: Window, request: any, origin = APP_ORIGIN) {
    window.dispatchEvent(
        new MessageEvent("message", {
            source: host,
            origin,
            data: {
                eventManager: "contentstack-adv-post-message",
                channel: request.channel,
                type: request.type,
                payload: { ok: true },
                error: undefined,
                metadata: {
                    hash: request.metadata.hash,
                    nature: "RESPONSE",
                },
            },
        })
    );
}

describe("client pin on the managers", () => {
    let host: Window;
    const originalParent = Object.getOwnPropertyDescriptor(window, "parent");

    beforeEach(() => {
        host = createHost();
        setTarget("parent", host);
        Object.defineProperty(window, "opener", {
            configurable: true,
            value: null,
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.body.innerHTML = "";
        if (originalParent) {
            Object.defineProperty(window, "parent", originalParent);
        }
        Object.defineProperty(window, "opener", {
            configurable: true,
            value: null,
        });
    });

    it.each([
        ["live-preview", "livePreview"],
        ["visual-builder", "visualBuilder"],
        ["timeline", "timeline"],
    ] as const)(
        "pins the %s channel to the reply origin after init",
        async (_name, key) => {
            const manager = (await loadManagers())[key];

            const init = manager.send("init", {});
            expect(posted(host)[0].origin).toBe("*");
            reply(host, posted(host)[0].message);
            await init;

            manager.send("later", {}).catch(() => {});
            const sends = posted(host);
            expect(sends).toHaveLength(2);
            expect(sends[1].message.type).toBe("later");
            expect(sends[1].origin).toBe(APP_ORIGIN);
        }
    );

    it("shares the pin between managers of the bundle", async () => {
        const managers = await loadManagers();

        const init = managers.livePreview.send("init", {});
        reply(host, posted(host)[0].message);
        await init;

        managers.visualBuilder.send("later", {}).catch(() => {});
        managers.timeline.send("later", {}).catch(() => {});

        expect(
            posted(host)
                .slice(1)
                .map((entry) => entry.origin)
        ).toEqual([APP_ORIGIN, APP_ORIGIN]);
    });

    it("sends init to any origin and stays unpinned while unanswered", async () => {
        const { livePreview } = await loadManagers();

        livePreview.send("init", {}).catch(() => {});
        livePreview.send("init", {}).catch(() => {});

        expect(posted(host).map((entry) => entry.origin)).toEqual(["*", "*"]);
    });

    it("pins a new tab opened with window.opener", async () => {
        const opener = createHost();
        setTarget("opener", opener);
        const { livePreview } = await loadManagers();

        const init = livePreview.send("init", {});
        reply(opener, posted(opener)[0].message);
        await init;

        livePreview.send("later", {}).catch(() => {});
        expect(posted(opener)[1].origin).toBe(APP_ORIGIN);
        expect(posted(host)).toHaveLength(0);
    });

    it("pins after a retry when the host missed the first init", async () => {
        const { sendInitWithRetry } = await import(
            "../../../common/sendInitWithRetry"
        );
        const { livePreview } = await loadManagers();
        vi.useFakeTimers();
        try {
            const result = sendInitWithRetry(() =>
                livePreview.send("init", {})
            );
            await vi.advanceTimersByTimeAsync(2500);
            expect(posted(host).length).toBeGreaterThan(1);

            const lastInit = posted(host).at(-1)!.message;
            reply(host, lastInit);
            await expect(result).resolves.toEqual({ ok: true });

            livePreview.send("later", {}).catch(() => {});
            expect(posted(host).at(-1)!.origin).toBe(APP_ORIGIN);
        } finally {
            vi.useRealTimers();
        }
    });

    it("rejects a send before the pin with NOT_PINNED and posts nothing", async () => {
        const errorSpy = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        const { livePreview } = await loadManagers();

        await expect(livePreview.send("later", {})).rejects.toBe(NOT_PINNED);

        expect(posted(host)).toHaveLength(0);
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it("does not answer a timeline request while init got no reply", async () => {
        const errorSpy = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        const { timeline } = await loadManagers();
        const handler = vi.fn();
        timeline.on("send-cslp-data", handler);

        window.dispatchEvent(
            new MessageEvent("message", {
                source: host,
                origin: APP_ORIGIN,
                data: {
                    eventManager: "contentstack-adv-post-message",
                    channel: "timeline",
                    type: "send-cslp-data",
                    payload: {},
                    error: undefined,
                    metadata: { hash: "request-1", nature: "REQUEST" },
                },
            })
        );
        await Promise.resolve();

        expect(posted(host)).toHaveLength(0);
        expect(handler).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
    });
});
