/**
 * @vitest-environment jsdom
 */

import { vi } from "vitest";

describe("handleWebCompare", () => {
    beforeEach(() => {
        vi.resetModules();
    });

    test("should register each timeline handler once when called twice", async () => {
        const { default: timelinePostMessage } = await import(
            "../../timelinePostMessage/timelinePostMessage"
        );
        const onSpy = vi.spyOn(timelinePostMessage!, "on");
        const { handleWebCompare } = await import("../compare");

        handleWebCompare();
        handleWebCompare();

        const events = onSpy.mock.calls.map(([event]) => event);
        expect(events.length).toBeGreaterThan(0);
        expect(new Set(events).size).toBe(events.length);
    });
    test("writes the diff in a Timeline compare frame through the init gate", async () => {
        const CSLP = "blog_post.bltabc123.en-us.title";
        const originalUrl = window.location.href;
        window.history.replaceState(
            {},
            "",
            "/?preview_timestamp=2026-01-01T00:00:00.000Z"
        );
        document.body.innerHTML = `<h1 data-cslp="${CSLP}">original</h1>`;
        vi.doMock("../../../common/inIframe", () => ({
            inIframe: () => true,
            inVisualEditor: () => false,
            isOpeningInNewTab: () => false,
        }));
        vi.doMock(
            "../../../livePreview/eventManager/livePreviewEventManager",
            () => ({
                default: {
                    send: vi.fn(() => new Promise(() => {})),
                    on: vi.fn(),
                },
            })
        );
        try {
            const { default: timelinePostMessage } = await import(
                "../../timelinePostMessage/timelinePostMessage"
            );
            const onSpy = vi.spyOn(timelinePostMessage!, "on");
            const { timelinePostMessageEvents } = await import(
                "../../timelinePostMessage/timelinePostMessage.constant"
            );
            const { sendInitializeLivePreviewPostMessageEvent } = await import(
                "../../../livePreview/eventManager/postMessageEvent.hooks"
            );

            sendInitializeLivePreviewPostMessageEvent();

            const handler = onSpy.mock.calls.find(
                ([event]) => event === timelinePostMessageEvents.DIFF_VALUE
            )![1] as (event: any) => Promise<unknown>;
            await handler({
                data: {
                    diff: {
                        [CSLP]: "<cs-compare class='cs-compare--added'>new</cs-compare><script>window.ran = true</script>",
                    },
                    type: "compare",
                },
            });

            const element = document.querySelector(`[data-cslp="${CSLP}"]`)!;
            expect(
                element.querySelector("cs-compare.cs-compare--added")
                    ?.textContent
            ).toBe("new");
            expect(element.querySelector("script")).toBeNull();
        } finally {
            window.history.replaceState({}, "", originalUrl);
            vi.doUnmock("../../../common/inIframe");
            vi.doUnmock(
                "../../../livePreview/eventManager/livePreviewEventManager"
            );
        }
    });
    describe("diff-value", () => {
        const CSLP = "blog_post.bltabc123.en-us.title";

        async function sendDiff(html: string) {
            document.body.innerHTML = `<h1 data-cslp="${CSLP}">original</h1>`;
            const { default: timelinePostMessage } = await import(
                "../../timelinePostMessage/timelinePostMessage"
            );
            const onSpy = vi.spyOn(timelinePostMessage!, "on");
            const { handleWebCompare } = await import("../compare");
            const { timelinePostMessageEvents } = await import(
                "../../timelinePostMessage/timelinePostMessage.constant"
            );
            handleWebCompare();
            const handler = onSpy.mock.calls.find(
                ([event]) => event === timelinePostMessageEvents.DIFF_VALUE
            )![1] as (event: any) => Promise<unknown>;
            await handler({
                data: { diff: { [CSLP]: html }, type: "compare" },
            });
            return document.querySelector(`[data-cslp="${CSLP}"]`)!;
        }

        test("removes script tags from diff HTML", async () => {
            const element = await sendDiff(
                "<script>window.ran = true</script>text"
            );
            expect(element.querySelector("script")).toBeNull();
            expect(element.textContent).toBe("text");
        });

        test("removes event handler attributes from diff HTML", async () => {
            const element = await sendDiff(
                '<img src=x onerror="window.ran=1">'
            );
            expect(element.querySelector("img")?.hasAttribute("onerror")).toBe(
                false
            );
        });

        test("keeps cs-compare wrappers and their classes", async () => {
            const element = await sendDiff(
                "<cs-compare class='cs-compare--added'>new</cs-compare> <cs-compare class='cs-compare--removed'>old</cs-compare>"
            );
            expect(
                element.querySelector("cs-compare.cs-compare--added")
                    ?.textContent
            ).toBe("new");
            expect(
                element.querySelector("cs-compare.cs-compare--removed")
                    ?.textContent
            ).toBe("old");
        });
    });
});
