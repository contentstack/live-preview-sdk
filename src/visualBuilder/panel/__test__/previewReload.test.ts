import type { MockInstance } from "vitest";
import { act } from "@testing-library/preact";
import { dockPanel } from "../dock";
import { isEditorReloading } from "../editorReload";
import { previewReloadStyles } from "../previewReload.style";
import { visualBuilderStyles } from "../../visualBuilder.style";

const PANEL_URL = "https://visual-builder.contentstack.com/panel/index.html";
const STORAGE_KEY = "cs-builder-preview-reload";
const BUSY = "visual-builder__page--busy";

const panel = () =>
    document.querySelector<HTMLIFrameElement>("iframe.visual-builder__panel")!;
const reloadButton = () =>
    document.querySelector<HTMLButtonElement>(
        "button.visual-builder__preview-reload"
    );
const settings = () =>
    document.querySelector<HTMLElement>(
        ".visual-builder__preview-reload-settings"
    );
const option = (mode: "auto" | "pause" | "manual") =>
    settings()!.querySelector<HTMLInputElement>(
        `input[type="radio"][value="${mode}"]`
    )!;
const seconds = () =>
    settings()!.querySelector<HTMLInputElement>('input[type="number"]')!;
const stepButton = (label: string) =>
    settings()!.querySelector<HTMLButtonElement>(
        `button[aria-label="${label}"]`
    )!;
const saveButton = () =>
    settings()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;

const fromPanel = (
    data: Record<string, unknown>,
    source = panel().contentWindow
) =>
    window.dispatchEvent(
        new MessageEvent("message", {
            data: { source: "cs-builder-panel", ...data },
            source,
        })
    );
const previewStale = () => fromPanel({ type: "preview-stale" });
const choose = (choice: Record<string, unknown>) =>
    localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
const reloadPage = () => {
    window.dispatchEvent(new Event("pagehide"));
    document.body.innerHTML = "";
    dockPanel(PANEL_URL);
};
const type = (input: HTMLInputElement, value: string) =>
    act(() => {
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
    });
const press = (el: HTMLElement) => act(() => el.click());

describe("reloading the preview of an SSR site on the user's terms", () => {
    let go: MockInstance;
    beforeEach(() => {
        go = vi.spyOn(window.history, "go").mockImplementation(() => {});
    });
    afterEach(() => {
        vi.useRealTimers();
        go.mockRestore();
        document.body.innerHTML = "";
        document.documentElement.classList.remove(BUSY);
        localStorage.clear();
        sessionStorage.clear();
    });

    describe("before the user has chosen", () => {
        test("a change shows the reload button and leaves the page as it is", () => {
            dockPanel(PANEL_URL);
            expect(reloadButton()).toBeNull();

            previewStale();

            expect(reloadButton()).not.toBeNull();
            expect(reloadButton()!.getAttribute("aria-label")).toBe(
                "Reload preview"
            );
            expect(go).not.toHaveBeenCalled();
        });

        test("the button shakes once when a reload becomes available", () => {
            dockPanel(PANEL_URL);
            previewStale();
            const shake = "visual-builder__preview-reload--shake";

            expect(reloadButton()!.classList.contains(shake)).toBe(true);
            reloadButton()!.dispatchEvent(new Event("animationend"));
            expect(reloadButton()!.classList.contains(shake)).toBe(false);

            previewStale();
            expect(reloadButton()!.classList.contains(shake)).toBe(false);
        });

        test("does not move for users who ask for reduced motion", () => {
            dockPanel(PANEL_URL);
            previewStale();
            const rules = [...document.querySelectorAll("style#_goober")]
                .map((style) => style.textContent)
                .join("")
                .replace(/\s/g, "");

            expect(rules).toContain("prefers-reduced-motion:reduce");
        });

        test("a click reloads the page as the editor's reload, so the form comes back open", () => {
            dockPanel(PANEL_URL);
            previewStale();

            reloadButton()!.click();

            expect(go).toHaveBeenCalledTimes(1);
            expect(isEditorReloading()).toBe(true);
        });

        test("asks how the preview should update once the page is back, not before", () => {
            dockPanel(PANEL_URL);
            previewStale();
            reloadButton()!.click();
            expect(settings()).toBeNull();

            reloadPage();

            expect(settings()).not.toBeNull();
            expect(settings()!.getAttribute("role")).toBe("dialog");
            expect(reloadButton()).toBeNull();
        });

        test("describes each option in a short line", () => {
            dockPanel(PANEL_URL);
            previewStale();
            reloadButton()!.click();
            reloadPage();
            const text = settings()!.textContent!.replace(/\s+/g, " ");

            expect(text).toContain("Auto");
            expect(text).toContain("Reload after every change.");
            expect(text).toContain("After a pause");
            expect(text).toContain(
                "Reload once you stop editing for this many seconds."
            );
            expect(text).toContain("Manual");
            expect(text).toContain(
                "Reload only when you click the reload button."
            );
        });

        test("does not ask again on a reload the user makes", () => {
            dockPanel(PANEL_URL);
            reloadPage();

            expect(settings()).toBeNull();
        });

        test("the page does not wait for a save to show", () => {
            dockPanel(PANEL_URL);

            fromPanel({ type: "canvas-busy", busy: true });

            expect(document.documentElement.classList.contains(BUSY)).toBe(
                false
            );
        });
    });

    describe("choosing", () => {
        const openSettings = () => {
            dockPanel(PANEL_URL);
            previewStale();
            reloadButton()!.click();
            reloadPage();
        };

        test("remembers the choice for this site", () => {
            openSettings();

            press(option("pause"));
            type(seconds(), "8");
            press(saveButton());

            expect(stored()).toEqual({ mode: "pause", seconds: 8 });
            expect(settings()).toBeNull();
            expect(reloadButton()).toBeNull();
        });

        test("the seconds show only once After a pause is chosen, starting at 5", () => {
            openSettings();
            expect(seconds()).toBeNull();

            press(option("pause"));

            expect(seconds().value).toBe("5");
            expect(settings()!.textContent).toContain("1 to 60 seconds");
        });

        test("the seconds are a whole number from 1 to 60, with the number keypad on phones", () => {
            openSettings();
            press(option("pause"));

            expect(seconds().min).toBe("1");
            expect(seconds().max).toBe("60");
            expect(seconds().step).toBe("1");
            expect(seconds().inputMode).toBe("numeric");
        });

        test("minus and plus move in steps of 5 seconds and stop at the bounds", () => {
            openSettings();
            press(option("pause"));

            press(stepButton("More seconds"));
            expect(seconds().value).toBe("10");
            press(stepButton("Fewer seconds"));
            press(stepButton("Fewer seconds"));
            expect(seconds().value).toBe("1");
            expect(stepButton("Fewer seconds").disabled).toBe(true);
            press(stepButton("More seconds"));
            expect(seconds().value).toBe("5");

            type(seconds(), "7");
            press(stepButton("More seconds"));
            expect(seconds().value).toBe("10");
            type(seconds(), "7");
            press(stepButton("Fewer seconds"));
            expect(seconds().value).toBe("5");

            type(seconds(), "58");
            press(stepButton("More seconds"));
            expect(seconds().value).toBe("60");
            expect(stepButton("More seconds").disabled).toBe(true);
            expect(stepButton("Fewer seconds").disabled).toBe(false);
        });

        test("scrolling over the seconds does not change them", () => {
            openSettings();
            press(option("pause"));
            const wheel = new WheelEvent("wheel", {
                deltaY: -100,
                bubbles: true,
                cancelable: true,
            });

            seconds().dispatchEvent(wheel);

            expect(wheel.defaultPrevented).toBe(true);
            expect(seconds().value).toBe("5");
        });

        test.each(["0", "61", "2.5", ""])(
            "a typed %j says what is allowed and cannot be saved",
            (value) => {
                openSettings();
                press(option("pause"));

                type(seconds(), value);

                expect(settings()!.textContent).toContain(
                    "Enter 1 to 60 seconds."
                );
                expect(saveButton().disabled).toBe(true);
                type(seconds(), "60");
                expect(settings()!.textContent).not.toContain(
                    "Enter 1 to 60 seconds."
                );
                expect(saveButton().disabled).toBe(false);
            }
        );

        test("the panel can open the choice again, showing the current one", () => {
            choose({ mode: "manual" });
            dockPanel(PANEL_URL);

            fromPanel({ type: "open-preview-reload-settings" });

            expect(settings()).not.toBeNull();
            expect(option("manual").checked).toBe(true);
        });

        test("only the panel can open it", () => {
            dockPanel(PANEL_URL);

            fromPanel({ type: "open-preview-reload-settings" }, window);

            expect(settings()).toBeNull();
        });
    });

    describe("Auto", () => {
        test("reloads on every change, with no button", () => {
            choose({ mode: "auto" });
            dockPanel(PANEL_URL);

            previewStale();

            expect(go).toHaveBeenCalledTimes(1);
            expect(isEditorReloading()).toBe(true);
            expect(reloadButton()).toBeNull();
        });

        test("the page waits for a save to show, as today", () => {
            choose({ mode: "auto" });
            dockPanel(PANEL_URL);

            fromPanel({ type: "canvas-busy", busy: true });

            expect(document.documentElement.classList.contains(BUSY)).toBe(
                true
            );
        });
    });

    test("the button sits above the builder's hover outlines on the page", () => {
        dockPanel(PANEL_URL);
        previewStale();
        const css = [...document.querySelectorAll("style#_goober")]
            .map((style) => style.textContent)
            .join("")
            .replace(/\s/g, "");
        const zIndexOf = (className: string) =>
            Number(
                new RegExp(`\\.${className}\\{[^}]*?z-index:(\\d+)`).exec(
                    css
                )?.[1] ?? 0
            );

        expect(
            zIndexOf(previewReloadStyles()["visual-builder__preview-reload"])
        ).toBeGreaterThan(
            zIndexOf(visualBuilderStyles()["visual-builder__hover-outline"])
        );
    });

    describe("Auto, while the user is still editing", () => {
        const hold = (active: boolean) =>
            fromPanel({ type: "preview-hold", id: "form-focus", active });
        beforeEach(() => {
            choose({ mode: "auto" });
            dockPanel(PANEL_URL);
        });

        test("waits while a side form field has focus, then reloads as soon as it loses it", () => {
            hold(true);
            previewStale();
            expect(go).not.toHaveBeenCalled();
            expect(reloadButton()).toBeNull();

            hold(false);
            expect(go).toHaveBeenCalledTimes(1);
            expect(isEditorReloading()).toBe(true);
        });

        test("does not reload when the user leaves a field with nothing changed", () => {
            hold(true);
            hold(false);

            expect(go).not.toHaveBeenCalled();
        });

        test("leaves the page usable while it waits, so a click on it can end the edit", () => {
            hold(true);
            fromPanel({ type: "canvas-busy", busy: true });

            expect(document.documentElement.classList.contains(BUSY)).toBe(
                false
            );
        });
    });

    describe("After a pause", () => {
        test("reloads once the changes stop for the chosen time", () => {
            vi.useFakeTimers();
            choose({ mode: "pause", seconds: 8 });
            dockPanel(PANEL_URL);

            previewStale();
            vi.advanceTimersByTime(7000);
            previewStale();
            vi.advanceTimersByTime(7000);
            expect(go).not.toHaveBeenCalled();
            expect(reloadButton()).not.toBeNull();

            vi.advanceTimersByTime(1000);
            expect(go).toHaveBeenCalledTimes(1);
            expect(isEditorReloading()).toBe(true);
        });

        describe("counts down only while the user is idle", () => {
            const focusOverlay = () => {
                let wrapper = document.querySelector<HTMLElement>(
                    ".visual-builder__overlay__wrapper"
                );
                if (!wrapper) {
                    wrapper = document.createElement("div");
                    wrapper.className = "visual-builder__overlay__wrapper";
                    document.body.append(wrapper);
                }
                return wrapper;
            };
            const observers: { callback: MutationCallback; target?: Node }[] =
                [];
            class WatchingObserver {
                private entry: { callback: MutationCallback; target?: Node };
                constructor(callback: MutationCallback) {
                    this.entry = { callback };
                    observers.push(this.entry);
                }
                observe(target: Node) {
                    this.entry.target = target;
                }
                disconnect() {
                    this.entry.target = undefined;
                }
                takeRecords() {
                    return [];
                }
            }
            const editOnPage = async (on: boolean) => {
                const wrapper = focusOverlay();
                wrapper.classList.toggle("visible", on);
                for (const { callback, target } of observers)
                    if (target === wrapper)
                        callback([], {} as MutationObserver);
            };
            const setHidden = (hidden: boolean) => {
                Object.defineProperty(document, "hidden", {
                    configurable: true,
                    get: () => hidden,
                });
                document.dispatchEvent(new Event("visibilitychange"));
            };
            beforeEach(() => {
                observers.length = 0;
                vi.stubGlobal("MutationObserver", WatchingObserver);
                vi.useFakeTimers();
                choose({ mode: "pause", seconds: 5 });
                dockPanel(PANEL_URL);
                focusOverlay();
            });
            afterEach(() => {
                vi.unstubAllGlobals();
                delete (document as { hidden?: boolean }).hidden;
            });

            test("waits while a field on the page is being edited", async () => {
                previewStale();
                await editOnPage(true);
                vi.advanceTimersByTime(60000);
                expect(go).not.toHaveBeenCalled();

                await editOnPage(false);
                vi.advanceTimersByTime(4999);
                expect(go).not.toHaveBeenCalled();
                vi.advanceTimersByTime(1);
                expect(go).toHaveBeenCalledTimes(1);
            });

            test("a change made while editing waits for the editing to end", async () => {
                await editOnPage(true);
                previewStale();
                vi.advanceTimersByTime(60000);
                expect(go).not.toHaveBeenCalled();

                await editOnPage(false);
                vi.advanceTimersByTime(5000);
                expect(go).toHaveBeenCalledTimes(1);
            });

            test("each edit starts the wait again from the full time", async () => {
                previewStale();
                vi.advanceTimersByTime(4000);
                await editOnPage(true);
                await editOnPage(false);
                vi.advanceTimersByTime(4000);
                expect(go).not.toHaveBeenCalled();
                vi.advanceTimersByTime(1000);
                expect(go).toHaveBeenCalledTimes(1);
            });

            test("waits while the panel shows a modal", () => {
                previewStale();
                fromPanel({ type: "modal-visibility", open: true });
                vi.advanceTimersByTime(60000);
                expect(go).not.toHaveBeenCalled();

                fromPanel({ type: "modal-visibility", open: false });
                vi.advanceTimersByTime(4999);
                expect(go).not.toHaveBeenCalled();
                vi.advanceTimersByTime(1);
                expect(go).toHaveBeenCalledTimes(1);
            });

            test("waits while the user is in another tab, such as a picker in Contentstack", () => {
                previewStale();
                setHidden(true);
                vi.advanceTimersByTime(60000);
                expect(go).not.toHaveBeenCalled();

                setHidden(false);
                vi.advanceTimersByTime(5000);
                expect(go).toHaveBeenCalledTimes(1);
            });

            const hold = (id: string, active: boolean, source?: Window) =>
                fromPanel({ type: "preview-hold", id, active }, source);

            test("waits while the panel holds it, for focus in the form or an app", () => {
                previewStale();
                hold("form-focus", true);
                vi.advanceTimersByTime(60000);
                expect(go).not.toHaveBeenCalled();

                hold("form-focus", false);
                vi.advanceTimersByTime(4999);
                expect(go).not.toHaveBeenCalled();
                vi.advanceTimersByTime(1);
                expect(go).toHaveBeenCalledTimes(1);
            });

            test("waits until every hold has ended", () => {
                previewStale();
                hold("form-focus", true);
                hold("app-overlay", true);
                hold("form-focus", false);
                vi.advanceTimersByTime(60000);
                expect(go).not.toHaveBeenCalled();

                hold("app-overlay", false);
                vi.advanceTimersByTime(5000);
                expect(go).toHaveBeenCalledTimes(1);
            });

            test("a hold the panel never ends lasts 2 minutes at most", () => {
                previewStale();
                hold("app-overlay", true);
                vi.advanceTimersByTime(120000 + 4999);
                expect(go).not.toHaveBeenCalled();
                vi.advanceTimersByTime(1);
                expect(go).toHaveBeenCalledTimes(1);
            });

            test("a reloaded panel's holds end", () => {
                previewStale();
                hold("form-focus", true);
                panel().dispatchEvent(new Event("load"));
                vi.advanceTimersByTime(5000);
                expect(go).toHaveBeenCalledTimes(1);
            });

            test("only the panel can hold", () => {
                previewStale();
                hold("form-focus", true, window);
                vi.advanceTimersByTime(5000);
                expect(go).toHaveBeenCalledTimes(1);
            });

            test("with nothing waiting, editing ends without a reload", async () => {
                await editOnPage(true);
                await editOnPage(false);
                vi.advanceTimersByTime(60000);
                expect(go).not.toHaveBeenCalled();
            });
        });

        test("a click reloads at once", () => {
            vi.useFakeTimers();
            choose({ mode: "pause", seconds: 8 });
            dockPanel(PANEL_URL);
            previewStale();

            reloadButton()!.click();
            vi.advanceTimersByTime(8000);

            expect(go).toHaveBeenCalledTimes(1);
        });

        test("the page does not wait for a save to show", () => {
            choose({ mode: "pause", seconds: 8 });
            dockPanel(PANEL_URL);

            fromPanel({ type: "canvas-busy", busy: true });

            expect(document.documentElement.classList.contains(BUSY)).toBe(
                false
            );
        });
    });

    describe("Manual", () => {
        test("never reloads by itself", () => {
            vi.useFakeTimers();
            choose({ mode: "manual" });
            dockPanel(PANEL_URL);

            previewStale();
            vi.advanceTimersByTime(60000);

            expect(go).not.toHaveBeenCalled();
            expect(reloadButton()).not.toBeNull();
        });

        test("a click reloads", () => {
            choose({ mode: "manual" });
            dockPanel(PANEL_URL);
            previewStale();

            reloadButton()!.click();

            expect(go).toHaveBeenCalledTimes(1);
            expect(isEditorReloading()).toBe(true);
        });
    });

    test.each(["pause", "manual"])(
        "%s: the button goes once the page shows the changes",
        (mode) => {
            choose({ mode, seconds: 5 });
            dockPanel(PANEL_URL);
            previewStale();
            expect(reloadButton()).not.toBeNull();

            reloadButton()!.click();
            reloadPage();

            expect(reloadButton()).toBeNull();
        }
    );

    test("the panel's choice opens with no button when nothing is waiting", () => {
        choose({ mode: "manual" });
        dockPanel(PANEL_URL);

        fromPanel({ type: "open-preview-reload-settings" });

        expect(settings()).not.toBeNull();
        expect(reloadButton()).toBeNull();
    });

    test("ignores a change reported by any window but the panel", () => {
        choose({ mode: "auto" });
        dockPanel(PANEL_URL);

        fromPanel({ type: "preview-stale" }, window);

        expect(go).not.toHaveBeenCalled();
        expect(reloadButton()).toBeNull();
    });
    describe.each([
        ["no choice yet", null],
        ["After a pause", { mode: "pause", seconds: 5 }],
        ["Manual", { mode: "manual" }],
    ])("after the reload button reloads the page, with %s", (_, choice) => {
        test("the page is usable again once the panel is ready", () => {
            if (choice) choose(choice);
            dockPanel(PANEL_URL);
            previewStale();
            press(reloadButton()!);
            reloadPage();
            expect(document.documentElement.classList.contains(BUSY)).toBe(
                true
            );

            fromPanel({ type: "canvas-busy", busy: false });

            expect(document.documentElement.classList.contains(BUSY)).toBe(
                false
            );
        });
    });
    test("the chooser and the button keep their place when the form's open button shows", () => {
        const rect = vi
            .spyOn(HTMLElement.prototype, "getBoundingClientRect")
            .mockImplementation(function (this: HTMLElement) {
                const top = this.hidden ? 0 : window.innerHeight - 69;
                return { top } as DOMRect;
            });
        dockPanel(PANEL_URL);
        previewStale();
        press(reloadButton()!);
        reloadPage();
        const anchor = settings()!.parentElement!;
        const before = anchor.style.bottom;

        fromPanel({ type: "form-visibility", open: false });
        previewStale();

        expect(anchor.style.bottom).toBe(before);
        rect.mockRestore();
    });
});
