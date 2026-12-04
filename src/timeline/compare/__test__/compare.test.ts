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
        describe("markup and restore", () => {
            async function setup(original: string) {
                document.body.innerHTML = `<div data-cslp="${CSLP}">${original}</div>`;
                const { default: timelinePostMessage } = await import(
                    "../../timelinePostMessage/timelinePostMessage"
                );
                const onSpy = vi.spyOn(timelinePostMessage!, "on");
                const { handleWebCompare } = await import("../compare");
                const { timelinePostMessageEvents } = await import(
                    "../../timelinePostMessage/timelinePostMessage.constant"
                );
                handleWebCompare();
                const handlerFor = (name: string) =>
                    onSpy.mock.calls.find(([event]) => event === name)![1] as (
                        event: any
                    ) => Promise<unknown>;
                const diffHandler = handlerFor(
                    timelinePostMessageEvents.DIFF_VALUE
                );
                const removeHandler = handlerFor(
                    timelinePostMessageEvents.REMOVE_DIFF
                );
                return {
                    element: document.querySelector(`[data-cslp="${CSLP}"]`)!,
                    showDiff: (html: string) =>
                        diffHandler({
                            data: { diff: { [CSLP]: html }, type: "compare" },
                        }),
                    removeDiff: () => removeHandler({ data: {} }),
                };
            }

            test("keeps a web component and removes its on* attributes", async () => {
                const { element, showDiff } = await setup("original");
                await showDiff(
                    '<my-widget onclick="window.ran=1" data-x="1">w</my-widget>'
                );
                const widget = element.querySelector("my-widget")!;
                expect(widget).not.toBeNull();
                expect(widget.hasAttribute("onclick")).toBe(false);
                expect(widget.getAttribute("data-x")).toBe("1");
            });

            test("keeps cs-compare with its class next to a web component", async () => {
                const { element, showDiff } = await setup("original");
                await showDiff(
                    '<my-widget>w</my-widget><cs-compare class="cs-compare--added">n</cs-compare>'
                );
                expect(
                    element.querySelector("cs-compare.cs-compare--added")
                ).not.toBeNull();
            });

            test("removes script, iframe and onerror while the diff is shown", async () => {
                const { element, showDiff } = await setup("original");
                await showDiff(
                    '<script>window.ran=1</script><iframe src="https://example.com"></iframe><img src="x" onerror="window.ran=1">'
                );
                expect(element.querySelector("script")).toBeNull();
                expect(element.querySelector("iframe")).toBeNull();
                expect(
                    element.querySelector("img")?.hasAttribute("onerror")
                ).toBe(false);
            });

            test("restores the original markup after remove-diff", async () => {
                const original =
                    '<figure><iframe src="https://example.com/embed"></iframe><figcaption>c</figcaption></figure>';
                const { element, showDiff, removeDiff } = await setup(original);
                const before = element.innerHTML;
                await showDiff(
                    '<cs-compare class="cs-compare--added">new</cs-compare>'
                );
                expect(element.querySelector("iframe")).toBeNull();
                await removeDiff();
                expect(element.innerHTML).toBe(before);
                expect(element.querySelector("figure iframe")).not.toBeNull();
            });

            test("removes a nested template while the diff is shown", async () => {
                const { element, showDiff } = await setup("original");
                await showDiff(
                    "<my-widget><template><b>t</b></template></my-widget><div><template><i>u</i></template></div>"
                );
                expect(element.querySelector("my-widget")).not.toBeNull();
                expect(element.querySelector("template")).toBeNull();
            });

            test("skips a detached element and restores the connected ones on remove-diff", async () => {
                document.body.innerHTML = `<p data-cslp="${CSLP}">one</p><p data-cslp="${CSLP}">two</p>`;
                const { default: timelinePostMessage } = await import(
                    "../../timelinePostMessage/timelinePostMessage"
                );
                const onSpy = vi.spyOn(timelinePostMessage!, "on");
                const { handleWebCompare } = await import("../compare");
                const { timelinePostMessageEvents } = await import(
                    "../../timelinePostMessage/timelinePostMessage.constant"
                );
                handleWebCompare();
                const handlerFor = (name: string) =>
                    onSpy.mock.calls.find(([event]) => event === name)![1] as (
                        event: any
                    ) => Promise<unknown>;
                await handlerFor(timelinePostMessageEvents.DIFF_VALUE)({
                    data: { diff: { [CSLP]: "<i>diff</i>" }, type: "compare" },
                });
                const [detached, connected] = Array.from(
                    document.querySelectorAll(`[data-cslp="${CSLP}"]`)
                );
                detached.remove();
                await expect(
                    handlerFor(timelinePostMessageEvents.REMOVE_DIFF)({
                        data: {},
                    })
                ).resolves.not.toThrow();
                expect(detached.innerHTML).toBe("<i>diff</i>");
                expect(connected.innerHTML).toBe("two");
            });

            test("forgets originals after remove-diff", async () => {
                const { element, showDiff, removeDiff } = await setup("first");
                await showDiff("<i>diff one</i>");
                await removeDiff();
                element.innerHTML = "second";
                await showDiff("<i>diff two</i>");
                await removeDiff();
                expect(element.innerHTML).toBe("second");
            });

            test("restores the first original after two diffs", async () => {
                const { element, showDiff, removeDiff } =
                    await setup("<b>original</b>");
                await showDiff("<i>first</i>");
                await showDiff("<i>second</i>");
                await removeDiff();
                expect(element.innerHTML).toBe("<b>original</b>");
            });

            test("restores an element whose diff markup carries a data-cslp attribute", async () => {
                const { element, showDiff, removeDiff } =
                    await setup("<b>original</b>");
                await showDiff(`<span data-cslp="${CSLP}.nested">new</span>`);
                expect(element.querySelector("[data-cslp]")).not.toBeNull();
                await removeDiff();
                expect(element.innerHTML).toBe("<b>original</b>");
            });

            test("restores the true original when an element was detached during an earlier remove-diff", async () => {
                const { element, showDiff, removeDiff } =
                    await setup("<b>original</b>");
                await showDiff("<i>first</i>");
                const parent = element.parentElement!;
                element.remove();
                await removeDiff();
                parent.appendChild(element);
                await showDiff("<i>second</i>");
                await removeDiff();
                expect(element.innerHTML).toBe("<b>original</b>");
            });
        });
    });
});
