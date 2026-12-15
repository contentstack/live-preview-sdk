import { NOT_PINNED_REJECTION, NO_ACK_REJECTION } from "../../__test__/notPinnedRejection";
import crypto from "crypto";

import packageJson from "../../../package.json";
import { sleep } from "../../__test__/utils";
import Config from "../../configManager/configManager";
import visualBuilderPostMessage from "../../visualBuilder/utils/visualBuilderPostMessage";
import { VisualBuilderPostMessageEvents } from "../../visualBuilder/utils/types/postMessage.types";
import {
    mockVisualBuilderInitEventListener,
    mockLivePreviewInitEventListener,
} from "../../livePreview/__test__/mock";
import livePreviewPostMessage from "../../livePreview/eventManager/livePreviewEventManager";
import { LIVE_PREVIEW_POST_MESSAGE_EVENTS } from "../../livePreview/eventManager/livePreviewEventManager.constant";
import { PublicLogger } from "../../logger/logger";
import { IInitData } from "../../types/types";
import ContentstackLivePreview from "../contentstack-live-preview-HOC";
import timelinePostMessage from "../../timeline/timelinePostMessage/timelinePostMessage";
import * as inIframeModule from "../../common/inIframe";
import { vi } from "vitest";

vi.mock("../../common/inIframe", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../common/inIframe")>()),
    inIframe: () => true,
}));

vi.mock("@contentstack/advanced-post-message", async () => {
    const { loopbackEventManagerModule } = await import(
        "../../__test__/loopbackEventManager"
    );
    return loopbackEventManagerModule();
});

Object.defineProperty(globalThis, "crypto", {
    value: {
        getRandomValues: (arr: Array<any>) => crypto.randomBytes(arr.length),
    },
});

describe("Live Preview HOC init", () => {
    beforeEach(() => {
        Config.reset();

        livePreviewPostMessage?.on(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.INIT,
            mockLivePreviewInitEventListener
        );

        visualBuilderPostMessage?.on(
            VisualBuilderPostMessageEvents.INIT,
            mockVisualBuilderInitEventListener
        );
    });

    afterAll(() => {
        vi.restoreAllMocks();
    });

    afterEach(() => {
        // @ts-ignore
        ContentstackLivePreview.previewConstructors = {};
        livePreviewPostMessage?.destroy({ soft: true });
        visualBuilderPostMessage?.destroy({ soft: true });
        vi.clearAllMocks();
    });

    afterAll(() => {
        Config.reset();
    });

    test("should initialize only the live preview ", async () => {
        if (!livePreviewPostMessage || !visualBuilderPostMessage) {
            throw new Error(
                "livePreviewPostMessage or visualBuilder is unavailable"
            );
        }

        const livePreviewPostMessageSpy = vi.spyOn(
            livePreviewPostMessage,
            "send"
        );

        const visualBuilderPostMessageSpy = vi.spyOn(
            visualBuilderPostMessage,
            "send"
        );

        ContentstackLivePreview.init({});

        expect(livePreviewPostMessageSpy).toHaveBeenCalledTimes(1);
        expect(visualBuilderPostMessageSpy).toHaveBeenCalledTimes(0);
    });

    test("should initialize both live preview and visual builder when mode is builder", async () => {
        if (!livePreviewPostMessage || !visualBuilderPostMessage) {
            throw new Error(
                "livePreviewPostMessage or visualBuilder is unavailable"
            );
        }

        const livePreviewPostMessageSpy = vi.spyOn(
            livePreviewPostMessage,
            "send"
        );

        const visualBuilderPostMessageSpy = vi.spyOn(
            visualBuilderPostMessage,
            "send"
        );

        ContentstackLivePreview.init({
            mode: "builder",
            stackDetails: {
                environment: "development",
                apiKey: "YOUR_API_KEY",
            },
        });

        await sleep();
        expect(livePreviewPostMessageSpy).toHaveBeenCalledTimes(1);
        expect(visualBuilderPostMessageSpy).toHaveBeenCalledWith('init', { isSSR: true, href: 'http://localhost:3000/' });
        expect(visualBuilderPostMessageSpy).toHaveBeenCalledWith('send-variant-and-locale');
        expect(visualBuilderPostMessageSpy).toHaveBeenCalledWith('get-highlight-variant-fields-status');
        expect(visualBuilderPostMessageSpy).toHaveBeenCalledWith('entries-in-current-page-changed', { entriesInCurrentPage: [] });
        expect(visualBuilderPostMessageSpy).toHaveBeenCalledTimes(4);
    });

    test("should return the existing live preview instance if it is already initialized", async () => {
        const PublicLoggerWarnSpy = vi.spyOn(PublicLogger, "warn");

        ContentstackLivePreview.init();
        ContentstackLivePreview.init();

        expect(PublicLoggerWarnSpy).toHaveBeenCalledTimes(1);
        expect(PublicLoggerWarnSpy).toHaveBeenCalledWith(
            "You have already initialized the Live Preview SDK. So, any subsequent initialization returns the existing SDK instance."
        );
    });

    test("should not send INIT postMessage when enable is false", () => {
        if (!livePreviewPostMessage) {
            throw new Error("livePreviewPostMessage is unavailable");
        }

        const livePreviewPostMessageSpy = vi.spyOn(livePreviewPostMessage, "send");

        // no await needed — LivePreview constructor runs synchronously when document.readyState is "complete" in jsdom
        ContentstackLivePreview.init({ enable: false });

        expect(livePreviewPostMessageSpy).not.toHaveBeenCalled();
    });

    test("should not register timeline handlers when enable is false", async () => {
        if (!timelinePostMessage) {
            throw new Error("timelinePostMessage is unavailable");
        }
        const timelineOnSpy = vi.spyOn(timelinePostMessage, "on");

        ContentstackLivePreview.init({ enable: false });
        await sleep();

        expect(timelineOnSpy).not.toHaveBeenCalled();
    });

    describe("Timeline compare handlers gate", () => {
        const initInFreshModules = async (framed: boolean) => {
            vi.resetModules();
            vi.doMock("../../common/inIframe", async (importOriginal) => ({
                ...(await importOriginal<typeof inIframeModule>()),
                inIframe: () => framed,
            }));
            const { default: freshTimelinePostMessage } = await import(
                "../../timeline/timelinePostMessage/timelinePostMessage"
            );
            const { default: FreshContentstackLivePreview } = await import(
                "../contentstack-live-preview-HOC"
            );
            if (!freshTimelinePostMessage) {
                throw new Error("timelinePostMessage is unavailable");
            }
            const timelineOnSpy = vi.spyOn(freshTimelinePostMessage, "on");
            FreshContentstackLivePreview.init({
                enable: true,
                stackDetails: { apiKey: "YOUR_API_KEY" },
            });
            await sleep();
            return timelineOnSpy;
        };

        afterEach(() => {
            window.history.replaceState({}, "", "/");
            vi.doUnmock("../../common/inIframe");
            vi.resetModules();
        });

        test("should not register timeline handlers when framed but not opened by Timeline", async () => {
            const timelineOnSpy = await initInFreshModules(true);

            expect(timelineOnSpy).not.toHaveBeenCalled();
        });

        test("should not register timeline handlers when opened by Timeline but not framed", async () => {
            window.history.replaceState({}, "", "/?preview_timestamp=1700000000");

            const timelineOnSpy = await initInFreshModules(false);

            expect(timelineOnSpy).not.toHaveBeenCalled();
        });

        test("should register timeline compare handlers when framed and opened by Timeline", async () => {
            window.history.replaceState({}, "", "/?preview_timestamp=1700000000");

            const timelineOnSpy = await initInFreshModules(true);

            expect(timelineOnSpy).toHaveBeenCalled();
        });
    });
});

describe("Live Preview HOC config", () => {
    beforeEach(() => {
        Config.reset();

        livePreviewPostMessage?.on(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.INIT,
            mockLivePreviewInitEventListener
        );

        visualBuilderPostMessage?.on(
            VisualBuilderPostMessageEvents.INIT,
            mockVisualBuilderInitEventListener
        );
    });

    afterAll(() => {
        vi.restoreAllMocks();
    });

    afterEach(() => {
        // @ts-ignore
        ContentstackLivePreview.previewConstructors = {};
        livePreviewPostMessage?.destroy({ soft: true });
        visualBuilderPostMessage?.destroy({ soft: true });
        vi.clearAllMocks();
    });

    afterAll(() => {
        Config.reset();
    });

    test("should set user config", async () => {
        const userConfig: Partial<IInitData> = {
            enable: true,
            stackDetails: {
                apiKey: "YOUR_API_KEY",
            },
        };

        ContentstackLivePreview.init(userConfig);

        expect(Config.get().stackDetails.apiKey).toBe("YOUR_API_KEY");
    });

    test("should set the hash from the URL", async () => {
        const searchParams = new URLSearchParams(window.location.search);
        searchParams.set("content_type_uid", "test");
        searchParams.set("entry_uid", "test");
        searchParams.set("live_preview", "test");

        // mock window location
        Object.defineProperty(window, "location", {
            writable: true,
            value: {
                search: searchParams.toString(),
            },
        });

        ContentstackLivePreview.init();

        expect(Config.get().hash).toBe("test");
        expect(Config.get().stackDetails.contentTypeUid).toBe("test");
        expect(Config.get().stackDetails.entryUid).toBe("test");

        expect(ContentstackLivePreview.config.stackDetails.contentTypeUid).toBe("test");
        expect(ContentstackLivePreview.config.stackDetails.entryUid).toBe("test");

        Object.defineProperty(window, "location", {
            writable: true,
            value: {
                search: "",
            },
        });
    });

    test("should throw error when window is not available", () => {
        vi.spyOn(PublicLogger, "warn");
        const originalWindow = global.window;

        // mock window deletion using define property
        Object.defineProperty(global, "window", {
            value: undefined,
        });

        expect(global.window).toBeUndefined();

        const userConfig: Partial<IInitData> = {
            enable: true,
            stackDetails: {
                apiKey: "YOUR_API_KEY",
            },
        };

        ContentstackLivePreview.init(userConfig);

        expect(PublicLogger.warn).toHaveBeenCalledTimes(1);
        expect(PublicLogger.warn).toHaveBeenCalledWith('The SDK is not initialized in the browser.');

        // restoring the window
        Object.defineProperty(global, "window", {
            value: originalWindow,
        });
    });
});

describe("Live Preview HOC hash", () => {
    beforeEach(() => {
        livePreviewPostMessage?.on(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.INIT,
            mockLivePreviewInitEventListener
        );

        visualBuilderPostMessage?.on(
            VisualBuilderPostMessageEvents.INIT,
            mockVisualBuilderInitEventListener
        );
    });

    afterAll(() => {
        vi.restoreAllMocks();
    });

    afterEach(() => {
        // @ts-ignore
        ContentstackLivePreview.previewConstructors = {};
        livePreviewPostMessage?.destroy({ soft: true });
        visualBuilderPostMessage?.destroy({ soft: true });

        Config.reset();
        vi.clearAllMocks();
    });

    test("should return empty string if live preview is not initialized", async () => {
        expect(ContentstackLivePreview.hash).toBe("");
    });

    test("should return hash if live preview is initialized", async () => {
        ContentstackLivePreview.init({
            ssr: false,
        });
        await sleep();

        await livePreviewPostMessage?.send(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.ON_CHANGE,
            {
                hash: "livePreviewHash1234",
            }
        );

        expect(ContentstackLivePreview.hash).toBe("livePreviewHash1234");
    });

    test("should return hash from the URL if live preview is not initialized", async () => {
        const searchParams = new URLSearchParams(window.location.search);
        searchParams.set("live_preview", "test");

        // mock window location
        Object.defineProperty(window, "location", {
            writable: true,
            value: {
                search: searchParams.toString(),
            },
        });

        expect(ContentstackLivePreview.hash).toBe("test");

        Object.defineProperty(window, "location", {
            writable: true,
            value: {
                search: "",
            },
        });
    });
});
describe("Live preview HOC onEntryChange", () => {
    beforeAll(() => {
        livePreviewPostMessage?.on(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.INIT,
            mockLivePreviewInitEventListener
        );
    });
    test("should save the callback when SDK is not yet initialized", async () => {
        const onChangeCallback1 = vi.fn();
        const onChangeCallback2 = vi.fn();
        ContentstackLivePreview.onEntryChange(onChangeCallback1, {
            skipInitialRender: true,
        });
        ContentstackLivePreview.onEntryChange(onChangeCallback2, {
            skipInitialRender: true,
        });

        ContentstackLivePreview.init({
            ssr: false,
        });
        await sleep();

        await livePreviewPostMessage?.send(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.ON_CHANGE,
            {
                hash: "livePreviewHash1234",
            }
        );

        expect(onChangeCallback1).toHaveBeenCalledTimes(1);
        expect(onChangeCallback2).toHaveBeenCalledTimes(1);
    });

    test("should save the callback when SDK is initialized", async () => {
        ContentstackLivePreview.init({
            ssr: false,
        });

        await sleep();

        const onChangeCallback1 = vi.fn();
        const onChangeCallback2 = vi.fn();
        ContentstackLivePreview.onEntryChange(onChangeCallback1, {
            skipInitialRender: true,
        });
        ContentstackLivePreview.onEntryChange(onChangeCallback2, {
            skipInitialRender: true,
        });

        await livePreviewPostMessage?.send(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.ON_CHANGE,
            {
                hash: "livePreviewHash1234",
            }
        );

        expect(onChangeCallback1).toHaveBeenCalledTimes(1);
    });

    test("should run the callback saved when SDK was uninitialized when the entry is changed", async () => {
        const onChangeCallback1 = vi.fn();
        ContentstackLivePreview.onEntryChange(onChangeCallback1);

        ContentstackLivePreview.init({
            ssr: false,
        });
        await sleep();

        expect(onChangeCallback1).toHaveBeenCalledTimes(1);
    });

    test("should honor the skipInitialRender option", async () => {
        const onChangeCallback1 = vi.fn();
        const onChangeCallback2 = vi.fn();
        ContentstackLivePreview.onEntryChange(onChangeCallback1, {
            skipInitialRender: true,
        });
        ContentstackLivePreview.onEntryChange(onChangeCallback2);

        ContentstackLivePreview.init({
            ssr: false,
        });
        await sleep();

        expect(onChangeCallback1).toHaveBeenCalledTimes(0);
        expect(onChangeCallback2).toHaveBeenCalledTimes(1);
    });
});

describe("Live preview HOC onLiveEdit", () => {
    test("should not run the callback when the live preview is not initialized", () => {
        const onLiveEditCallback = vi.fn();
        ContentstackLivePreview.onLiveEdit(onLiveEditCallback);

        expect(onLiveEditCallback).toHaveBeenCalledTimes(0);
    });
});

describe("Live Preview HOC unsubscribeOnEntryChange", () => {
    describe("unsubscribing with callback ID", () => {
        test("callback should be removed, before SDK has initialized", async () => {
            const onChangeCallbackToStay = vi.fn();
            const onChangeCallbackToBeRemoved = vi.fn();

            ContentstackLivePreview.onEntryChange(onChangeCallbackToStay);

            const callbackUidToBeRemoved =
                ContentstackLivePreview.onEntryChange(
                    onChangeCallbackToBeRemoved
                );

            ContentstackLivePreview.unsubscribeOnEntryChange(
                callbackUidToBeRemoved
            );

            ContentstackLivePreview.init({
                ssr: false,
            });
            await sleep();

            await livePreviewPostMessage?.send(
                LIVE_PREVIEW_POST_MESSAGE_EVENTS.ON_CHANGE,
                { hash: "livePreviewHash1234" }
            );

            expect(onChangeCallbackToBeRemoved).toHaveBeenCalledTimes(1);
            expect(onChangeCallbackToStay).toHaveBeenCalledTimes(2);
        });
        test("callback should be removed, after SDK has initialized", async () => {
            const onChangeCallbackToStay = vi.fn();
            const onChangeCallbackToBeRemoved = vi.fn();

            ContentstackLivePreview.onEntryChange(onChangeCallbackToStay);

            const callbackUidToBeRemoved =
                ContentstackLivePreview.onEntryChange(
                    onChangeCallbackToBeRemoved
                );

            ContentstackLivePreview.init({
                ssr: false,
            });

            ContentstackLivePreview.unsubscribeOnEntryChange(
                callbackUidToBeRemoved
            );

            await sleep();

            await livePreviewPostMessage?.send(
                LIVE_PREVIEW_POST_MESSAGE_EVENTS.ON_CHANGE,
                { hash: "livePreviewHash1234" }
            );

            expect(onChangeCallbackToBeRemoved).toHaveBeenCalledTimes(1);
            expect(onChangeCallbackToStay).toHaveBeenCalledTimes(2);
        });
        test("should warn user if callback is not present", async () => {
            const spiedConsole = vi.spyOn(PublicLogger, "warn");

            ContentstackLivePreview.unsubscribeOnEntryChange(
                "invalidCallbackId"
            );

            expect(spiedConsole).toHaveBeenCalledTimes(1);
            expect(spiedConsole).toHaveBeenCalledWith(
                "No subscriber found with the given id."
            );

            spiedConsole.mockRestore();
        });
    });

    describe("unsubscribing with callback function", () => {
        afterAll(() => {
            vi.clearAllMocks();
        });
        test("callback should be removed, before SDK has initialized", async () => {
            const onChangeCallbackToStay = vi.fn();
            const onChangeCallbackToBeRemoved = vi.fn();

            ContentstackLivePreview.onEntryChange(onChangeCallbackToStay);
            ContentstackLivePreview.onEntryChange(onChangeCallbackToBeRemoved);

            ContentstackLivePreview.unsubscribeOnEntryChange(
                onChangeCallbackToBeRemoved
            );

            ContentstackLivePreview.init({
                ssr: false,
            });
            await sleep();

            await livePreviewPostMessage?.send(
                LIVE_PREVIEW_POST_MESSAGE_EVENTS.ON_CHANGE,
                { hash: "livePreviewHash1234" }
            );

            expect(onChangeCallbackToBeRemoved).toHaveBeenCalledTimes(1);
            expect(onChangeCallbackToStay).toHaveBeenCalledTimes(2);
        });
        test("callback should be removed, after SDK has initialized", async () => {
            const onChangeCallbackToStay = vi.fn();
            const onChangeCallbackToBeRemoved = vi.fn();

            ContentstackLivePreview.onEntryChange(onChangeCallbackToStay);
            ContentstackLivePreview.onEntryChange(onChangeCallbackToBeRemoved);

            ContentstackLivePreview.init({
                ssr: false,
            });
            await sleep();

            ContentstackLivePreview.unsubscribeOnEntryChange(
                onChangeCallbackToBeRemoved
            );

            await livePreviewPostMessage?.send(
                LIVE_PREVIEW_POST_MESSAGE_EVENTS.ON_CHANGE,
                { hash: "livePreviewHash1234" }
            );

            expect(onChangeCallbackToBeRemoved).toHaveBeenCalledTimes(1);
            expect(onChangeCallbackToStay).toHaveBeenCalledTimes(2);
        });
        test("should warn user if callback is not present", async () => {
            const spiedConsole = vi.spyOn(PublicLogger, "warn");

            ContentstackLivePreview.unsubscribeOnEntryChange(vi.fn());

            expect(spiedConsole).toHaveBeenCalledTimes(1);
            expect(spiedConsole).toHaveBeenCalledWith(
                "No subscriber found with the given callback."
            );
        });
    });
});

describe("setPageContext", () => {
    const context = { entryUid: "entry-123", contentTypeUid: "blog_post" };

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test("should store the page context on Config", () => {
        vi.spyOn(inIframeModule, "inIframe").mockReturnValue(false);

        ContentstackLivePreview.setPageContext(context);

        expect(Config.get().pageContext).toEqual(context);
    });

    test("should send PAGE_CONTEXT post message when inside an iframe", () => {
        vi.spyOn(inIframeModule, "inIframe").mockReturnValue(true);
        const sendSpy = vi
            .spyOn(visualBuilderPostMessage as any, "send")
            .mockResolvedValue(undefined);

        ContentstackLivePreview.setPageContext(context);

        expect(sendSpy).toHaveBeenCalledWith(
            VisualBuilderPostMessageEvents.PAGE_CONTEXT,
            context
        );
    });

    test("sends only the entry and content type in PAGE_CONTEXT, so the Studio template reaches the editor only through the Start Editing link", () => {
        vi.spyOn(inIframeModule, "inIframe").mockReturnValue(true);
        const sendSpy = vi
            .spyOn(visualBuilderPostMessage as any, "send")
            .mockResolvedValue(undefined);

        ContentstackLivePreview.setPageContext({
            ...context,
            compositionUid: "promo",
        });

        expect(sendSpy).toHaveBeenCalledWith(
            VisualBuilderPostMessageEvents.PAGE_CONTEXT,
            {
                entryUid: context.entryUid,
                contentTypeUid: context.contentTypeUid,
            }
        );
    });

    test("should not send PAGE_CONTEXT post message when not inside an iframe", () => {
        vi.spyOn(inIframeModule, "inIframe").mockReturnValue(false);
        const sendSpy = vi
            .spyOn(visualBuilderPostMessage as any, "send")
            .mockResolvedValue(undefined);

        ContentstackLivePreview.setPageContext(context);

        expect(sendSpy).not.toHaveBeenCalled();
    });

    test.each([
        ["no ACK", NO_ACK_REJECTION],
        [
            "NOT_PINNED",
            NOT_PINNED_REJECTION,
        ],
    ])("should not log an error when the post message send rejects with %s", async (_name, rejection) => {
        vi.spyOn(inIframeModule, "inIframe").mockReturnValue(true);
        vi.spyOn(visualBuilderPostMessage as any, "send").mockRejectedValue(
            rejection
        );
        const errorSpy = vi.spyOn(PublicLogger, "error");

        ContentstackLivePreview.setPageContext(context);
        await sleep(0);

        expect(errorSpy).not.toHaveBeenCalled();
    });

    test("should log an error when the post message send fails", async () => {
        vi.spyOn(inIframeModule, "inIframe").mockReturnValue(true);
        const error = new Error("postMessage failed");
        vi.spyOn(visualBuilderPostMessage as any, "send").mockRejectedValue(
            error
        );
        const errorSpy = vi.spyOn(PublicLogger, "error");

        ContentstackLivePreview.setPageContext(context);
        await sleep(0);

        expect(errorSpy).toHaveBeenCalledWith(
            "Failed to send page context to Visual Builder.",
            error
        );
    });
});

describe("getSdkVersion", () => {
    test("should return current version", () => {
        // we put the version from the package.json file
        // to the environment variable. Hence, we will add
        // the version from the package.json file to the
        // environment variable.
        process.env.PACKAGE_VERSION = packageJson.version;

        expect(ContentstackLivePreview.getSdkVersion()).toBe(
            packageJson.version
        );
    });
});
