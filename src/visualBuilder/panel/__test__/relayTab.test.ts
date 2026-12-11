import Config from "../../../configManager/configManager";
import {
    adoptRelayTab,
    previewUrlToLoad,
    relayTab,
    waitForRelayTab,
} from "../relayTab";

const APP_ORIGIN = "https://app.contentstack.com";
const HERE = { source: "cs-builder-relay", type: "here" };

const tab = () => {
    const frame = document.createElement("iframe");
    document.body.appendChild(frame);
    return frame.contentWindow as Window;
};
const setOpener = (value: Window | null) =>
    Object.defineProperty(window, "opener", { value, configurable: true });
const say = (source: Window, data: unknown = HERE, origin = APP_ORIGIN) =>
    window.dispatchEvent(new MessageEvent("message", { data, origin, source }));

describe("the Visual Editor tab this site works with", () => {
    let stop: (() => void) | undefined;

    afterEach(() => {
        stop?.();
        stop = undefined;
        adoptRelayTab(null);
        setOpener(null);
        document.body.innerHTML = "";
        Config.reset();
    });

    test("is the tab that opened this site", () => {
        const opener = tab();
        setOpener(opener);

        expect(relayTab()).toBe(opener);
    });

    test("is otherwise the Contentstack tab that says it is here", () => {
        const editor = tab();
        const onHere = vi.fn();
        stop = waitForRelayTab(onHere);

        say(editor);

        expect(onHere).toHaveBeenCalledTimes(1);
        expect(relayTab()).toBe(editor);
    });

    test("ignores a tab on another origin", () => {
        const onHere = vi.fn();
        stop = waitForRelayTab(onHere);

        say(tab(), HERE, "https://evil.example");

        expect(onHere).not.toHaveBeenCalled();
        expect(relayTab()).toBeNull();
    });

    test("ignores other messages from the app", () => {
        const onHere = vi.fn();
        stop = waitForRelayTab(onHere);

        say(tab(), { source: "cs-builder-relay", type: "ready" });

        expect(onHere).not.toHaveBeenCalled();
    });

    test("passes on the preview URL the tab sends", () => {
        const onHere = vi.fn();
        stop = waitForRelayTab(onHere);

        say(tab(), {
            ...HERE,
            previewUrl: "http://localhost:3000/?live_preview=h1",
        });

        expect(onHere).toHaveBeenCalledWith(
            "http://localhost:3000/?live_preview=h1"
        );
    });

    test("stops listening when asked", () => {
        const onHere = vi.fn();
        waitForRelayTab(onHere)();

        say(tab());

        expect(onHere).not.toHaveBeenCalled();
    });
});

describe("the preview URL a page opened without Live Preview reloads at", () => {
    const here = window.location.href;

    test("is the editor's URL for this page when this page has no preview hash", () => {
        const url = new URL("/?live_preview=h1&entry_uid=e1", here).href;

        expect(previewUrlToLoad(url)).toBe(url);
    });

    test("is a hash-router URL whose preview hash sits in the fragment", () => {
        const url = new URL("/#/blog?live_preview=h1", here).href;

        expect(previewUrlToLoad(url)).toBe(url);
    });

    test.each([
        ["no URL", undefined],
        ["a URL without a preview hash", new URL("/about", here).href],
        ["another origin", "https://evil.example/?live_preview=h1"],
        ["something that is not a URL", "not a url"],
    ])("is none for %s", (_, url) => {
        expect(previewUrlToLoad(url)).toBeNull();
    });

    test("is none when this page already has that preview hash", () => {
        window.history.replaceState(null, "", "/?live_preview=h1");

        expect(
            previewUrlToLoad(new URL("/?live_preview=h1", here).href)
        ).toBeNull();
        window.history.replaceState(null, "", "/");
    });
});
