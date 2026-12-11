import type { MockInstance } from "vitest";
import { adoptRelayTab } from "../relayTab";
import { dockPanel, markEditorReload } from "../dock";
import { dockStyles } from "../dock.style";
import Config from "../../../configManager/configManager";
import { visualBuilderStyles } from "../../visualBuilder.style";

const PANEL_URL = "https://visual-builder.contentstack.com/panel/index.html";
const panels = () =>
    document.querySelectorAll<HTMLIFrameElement>(
        "iframe.visual-builder__panel"
    );
const toggle = () =>
    document.querySelector<HTMLButtonElement>(
        "button.visual-builder__panel-toggle"
    )!;
const resizeHandle = () =>
    document.querySelector<HTMLElement>(
        ".visual-builder__panel-resize-handle"
    )!;
/** What the panel tells the page about its side form, which sizes the dock. */
const formShows = (
    open: boolean,
    source: Window | null = panels()[0].contentWindow
) =>
    window.dispatchEvent(
        new MessageEvent("message", {
            data: { source: "cs-builder-panel", type: "form-visibility", open },
            source,
        })
    );

const PAGE_DOCKED = "visual-builder__page--docked";
const rulesFor = (className: string) => {
    const css = [...document.querySelectorAll("style#_goober")]
        .map((style) => style.textContent)
        .join("")
        .replace(/\s/g, "");
    return [...css.matchAll(new RegExp(`\\.${className}\\{([^}]*)\\}`, "g"))]
        .map((m) => m[1])
        .join(";");
};
const zIndexOf = (className: string) =>
    Number(/z-index:(\d+)/.exec(rulesFor(className))?.[1] ?? 0);

describe("dockPanel", () => {
    afterEach(() => {
        document.body.innerHTML = "";
        document.documentElement.style.marginRight = "";
    });

    test("docks the panel iframe on the right of the page", () => {
        dockPanel(PANEL_URL);

        const [panel] = panels();
        expect(panel.src).toBe(PANEL_URL);
        expect(panel.title).toBeTruthy();
        expect(
            panel.classList.contains(dockStyles()["visual-builder__panel"])
        ).toBe(true);
        const rules = [...document.querySelectorAll("style#_goober")]
            .map((style) => style.textContent)
            .join("")
            .replace(/\s/g, "");
        expect(rules).toContain("position:fixed");
        expect(rules).toContain("right:0");
    });

    test("is as wide as the side form in Visual Editor's framed editor", () => {
        dockPanel(PANEL_URL);
        formShows(true);

        // Visual Editor's DEFAULT_SIDEBAR_WIDTH: a 72px tab rail and 400px of form.
        expect(panels()[0].style.width).toBe("472px");
    });

    test("pushes the page aside by the panel's width instead of covering it", () => {
        dockPanel(PANEL_URL);
        formShows(true);

        expect(document.documentElement.style.marginRight).toBe(
            panels()[0].style.width
        );
    });

    test("docks only once", () => {
        dockPanel(PANEL_URL);
        dockPanel(PANEL_URL);

        expect(panels()).toHaveLength(1);
    });

    // The CMS's own modals open in the Visual Editor tab (the site's opener); only this page may bring it forward.
    describe("bringing the Visual Editor tab forward", () => {
        const TAB = "cs-vb-relay-00000000-0000-4000-8000-000000000000";
        let open: MockInstance<typeof window.open>;
        const fromPanel = (
            tabName: unknown,
            source: Window | null = panels()[0].contentWindow
        ) =>
            window.dispatchEvent(
                new MessageEvent("message", {
                    data: {
                        source: "cs-builder-panel",
                        type: "show-editor-tab",
                        tabName,
                    },
                    source,
                })
            );
        const setOpener = (opener: unknown) =>
            Object.defineProperty(window, "opener", {
                value: opener,
                configurable: true,
            });

        beforeEach(() => {
            open = vi.spyOn(window, "open").mockReturnValue(null);
            setOpener({ closed: false });
            dockPanel(PANEL_URL);
        });

        afterEach(() => {
            open.mockRestore();
            setOpener(null);
        });

        test("brings it forward by its name, without loading anything in it", () => {
            fromPanel(TAB);

            expect(open).toHaveBeenCalledWith("", TAB);
        });

        test("brings forward the Visual Editor tab this site opened, which is not its opener", () => {
            setOpener(null);
            adoptRelayTab({ closed: false } as Window);

            fromPanel(TAB);

            expect(open).toHaveBeenCalledWith("", TAB);
            adoptRelayTab(null);
        });

        test.each([
            ["a name it did not give", "_blank"],
            ["a name with anything after it", `${TAB}/x`],
            ["no name", undefined],
        ])("ignores %s", (_, name) => {
            fromPanel(name);

            expect(open).not.toHaveBeenCalled();
        });

        // A missing tab would be opened as a new blank one instead.
        test.each([
            ["closed", { closed: true }],
            ["gone", null],
        ])("does nothing once the Visual Editor tab is %s", (_, opener) => {
            setOpener(opener);

            fromPanel(TAB);

            expect(open).not.toHaveBeenCalled();
        });

        test("ignores the request from any window but the panel", () => {
            fromPanel(TAB, window);

            expect(open).not.toHaveBeenCalled();
        });
    });

    describe("collapsed until the side form opens", () => {
        test("starts collapsed: the page keeps its full width and the panel takes none", () => {
            dockPanel(PANEL_URL);

            expect(document.documentElement.style.marginRight).toBe("");
            expect(panels()[0].style.width).toBe("0px");
            expect(resizeHandle().hidden).toBe(true);
        });

        test("opens to the side form's width when the panel says the form shows", () => {
            dockPanel(PANEL_URL);

            formShows(true);

            expect(panels()[0].style.width).toBe("472px");
            expect(document.documentElement.style.marginRight).toBe("472px");
            expect(resizeHandle().hidden).toBe(false);
        });

        test("collapses again when the form closes, and gives the page its width back", () => {
            dockPanel(PANEL_URL);
            formShows(true);

            formShows(false);

            expect(panels()[0].style.width).toBe("0px");
            expect(document.documentElement.style.marginRight).toBe("");
            expect(resizeHandle().hidden).toBe(true);
        });

        test("ignores that from any window but the panel", () => {
            dockPanel(PANEL_URL);

            formShows(true, window);

            expect(panels()[0].style.width).toBe("0px");
        });

        test("reaches the window's edge: the page's own scrollbar is hidden while the form shows", () => {
            dockPanel(PANEL_URL);
            const docked = () =>
                document.documentElement.classList.contains(PAGE_DOCKED);

            formShows(true);
            expect(docked()).toBe(true);
            expect(rulesFor(dockStyles()[PAGE_DOCKED])).toContain(
                "scrollbar-width:none"
            );

            formShows(false);
            expect(docked()).toBe(false);
        });

        test("stays collapsed when the window resizes", () => {
            dockPanel(PANEL_URL);

            window.dispatchEvent(new Event("resize"));

            expect(document.documentElement.style.marginRight).toBe("");
        });
    });

    describe("over the whole window while the panel shows a modal", () => {
        const modalShows = (
            open: boolean,
            source: Window | null = panels()[0].contentWindow
        ) =>
            window.dispatchEvent(
                new MessageEvent("message", {
                    data: {
                        source: "cs-builder-panel",
                        type: "modal-visibility",
                        open,
                    },
                    source,
                })
            );

        test("spreads the panel over the window, so the modal centres over the site", () => {
            dockPanel(PANEL_URL);
            formShows(true);

            modalShows(true);

            expect(panels()[0].style.width).toBe("100vw");
            expect(resizeHandle().hidden).toBe(true);
        });

        test("leaves the page where it is underneath", () => {
            dockPanel(PANEL_URL);
            formShows(true);

            modalShows(true);

            expect(document.documentElement.style.marginRight).toBe("472px");
        });

        test("goes back to the dock when the modal closes", () => {
            dockPanel(PANEL_URL);
            formShows(true);
            modalShows(true);

            modalShows(false);

            expect(panels()[0].style.width).toBe("472px");
            expect(resizeHandle().hidden).toBe(false);
        });

        test("covers the window from a collapsed dock too, and collapses again after", () => {
            dockPanel(PANEL_URL);
            formShows(false);

            modalShows(true);
            expect(panels()[0].style.width).toBe("100vw");
            expect(document.documentElement.style.marginRight).toBe("");
            expect(toggle().hidden).toBe(true);

            modalShows(false);
            expect(panels()[0].style.width).toBe("0px");
            expect(toggle().hidden).toBe(false);
        });

        test("ignores that from any window but the panel", () => {
            dockPanel(PANEL_URL);
            formShows(true);

            modalShows(true, window);

            expect(panels()[0].style.width).toBe("472px");
        });
    });

    // An SSR site reloads the whole page on every edit; the form should not close each time.
    describe("across a reload the editor itself causes", () => {
        afterEach(() => sessionStorage.clear());
        const leave = () => window.dispatchEvent(new Event("pagehide"));

        test("comes back open, page still pushed aside, and asks the panel to reopen its form", () => {
            dockPanel(PANEL_URL);
            formShows(true);
            markEditorReload();
            leave();
            document.body.innerHTML = "";

            dockPanel(PANEL_URL);
            expect(panels()[0].style.width).toBe("472px");
            expect(document.documentElement.style.marginRight).toBe("472px");
            const post = vi
                .spyOn(panels()[0].contentWindow!, "postMessage")
                .mockImplementation(() => {});
            // The reloaded panel boots closed, as on any reload.
            formShows(false);

            expect(post).toHaveBeenCalledWith(
                { source: "cs-builder-host", type: "open-form" },
                "https://visual-builder.contentstack.com"
            );
            expect(panels()[0].style.width).toBe("472px");
        });

        test("stays collapsed when the form was closed before it", () => {
            dockPanel(PANEL_URL);
            formShows(false);
            markEditorReload();
            leave();
            document.body.innerHTML = "";

            dockPanel(PANEL_URL);

            expect(panels()[0].style.width).toBe("0px");
        });

        test("a reload by the user still comes back collapsed", () => {
            dockPanel(PANEL_URL);
            formShows(true);
            leave();
            document.body.innerHTML = "";

            dockPanel(PANEL_URL);

            expect(panels()[0].style.width).toBe("0px");
        });
    });

    // While the panel says an SSR edit is on its way, the page is stale: wait, do not edit it.
    describe("busy while the panel is updating the page", () => {
        const BUSY = "visual-builder__page--busy";
        const panelSaysBusy = (
            busy: boolean,
            source: Window | null = panels()[0].contentWindow
        ) =>
            window.dispatchEvent(
                new MessageEvent("message", {
                    data: {
                        source: "cs-builder-panel",
                        type: "canvas-busy",
                        busy,
                    },
                    source,
                })
            );
        const isBusy = () => document.documentElement.classList.contains(BUSY);
        beforeEach(() => {
            localStorage.setItem(
                "cs-builder-preview-reload",
                JSON.stringify({ mode: "auto" })
            );
        });
        const pageEvents = () => {
            const seen: string[] = [];
            const root = document.documentElement;
            const log = (e: Event) => e.target === root && seen.push(e.type);
            root.addEventListener("mouseleave", log);
            root.addEventListener("mouseenter", log);
            return seen;
        };
        afterEach(() => {
            document.documentElement.classList.remove(BUSY);
            sessionStorage.clear();
            localStorage.removeItem("cs-builder-preview-reload");
        });

        test("shows the waiting cursor over the page", () => {
            dockPanel(PANEL_URL);

            panelSaysBusy(true);

            expect(isBusy()).toBe(true);
            const rules = [...document.querySelectorAll("style#_goober")]
                .map((style) => style.textContent)
                .join("")
                .replace(/\s/g, "");
            expect(rules).toContain("cursor:progress!important");
        });

        test("hides the builder's edit cursor and outlines, and keeps them hidden over the page", () => {
            dockPanel(PANEL_URL);
            const seen = pageEvents();
            // The builder shows its edit cursor from window moves over a field, registered after the dock.
            const builderMove = vi.fn();
            window.addEventListener("mousemove", builderMove);

            panelSaysBusy(true);
            document.body.dispatchEvent(
                new MouseEvent("mousemove", { bubbles: true })
            );

            expect(seen).toEqual(["mouseleave"]);
            expect(builderMove).not.toHaveBeenCalled();

            panelSaysBusy(false);
            document.body.dispatchEvent(
                new MouseEvent("mousemove", { bubbles: true })
            );
            expect(builderMove).toHaveBeenCalledTimes(1);
            window.removeEventListener("mousemove", builderMove);
        });

        test("lets nothing on the page be clicked into edit, then gives it back", () => {
            dockPanel(PANEL_URL);
            // The builder listens for clicks on the window, after the dock.
            const builderClick = vi.fn();
            window.addEventListener("click", builderClick, { capture: true });

            panelSaysBusy(true);
            document.body.click();
            expect(builderClick).not.toHaveBeenCalled();

            panelSaysBusy(false);
            document.body.click();
            expect(builderClick).toHaveBeenCalledTimes(1);
            expect(isBusy()).toBe(false);
            window.removeEventListener("click", builderClick, {
                capture: true,
            });
        });

        // The old page stays up until the server has rendered the new one, which can outlast the panel's grace.
        test("stays waiting from the editor's reload until the page goes, whatever the panel says after", () => {
            dockPanel(PANEL_URL);
            panelSaysBusy(true);

            markEditorReload();
            window.dispatchEvent(new Event("beforeunload"));
            panelSaysBusy(false);

            expect(isBusy()).toBe(true);
        });

        test("waits from the editor's reload even when nothing said busy before it", () => {
            dockPanel(PANEL_URL);

            markEditorReload();
            window.dispatchEvent(new Event("beforeunload"));

            expect(isBusy()).toBe(true);
        });

        test("does not wait when the user reloads the page", () => {
            dockPanel(PANEL_URL);

            window.dispatchEvent(new Event("beforeunload"));

            expect(isBusy()).toBe(false);
        });

        test("starts busy after a reload the editor caused, until the panel says the page is ready", () => {
            dockPanel(PANEL_URL);
            formShows(true);
            markEditorReload();
            window.dispatchEvent(new Event("pagehide"));
            document.body.innerHTML = "";

            dockPanel(PANEL_URL);
            expect(isBusy()).toBe(true);

            panelSaysBusy(false);
            expect(isBusy()).toBe(false);
        });

        test("a reload by the user is not busy", () => {
            dockPanel(PANEL_URL);
            formShows(true);
            window.dispatchEvent(new Event("pagehide"));
            document.body.innerHTML = "";

            dockPanel(PANEL_URL);

            expect(isBusy()).toBe(false);
        });

        test("ignores that from any window but the panel", () => {
            dockPanel(PANEL_URL);

            panelSaysBusy(true, window);

            expect(isBusy()).toBe(false);
        });
    });

    // It takes the site's Start Editing slot: the site already chose where that button may cover its page.
    describe("the open button, where the site puts Start Editing", () => {
        afterEach(() => Config.reset());

        test("appears once the panel is up and its form is closed", () => {
            dockPanel(PANEL_URL);
            // Before the panel boots nothing would answer a click.
            expect(toggle().hidden).toBe(true);

            formShows(false);

            expect(toggle().hidden).toBe(false);
            expect(toggle().type).toBe("button");
            expect(toggle().getAttribute("aria-label")).toBeTruthy();
        });

        test("sits above the builder's hover outlines on the page", () => {
            dockPanel(PANEL_URL);
            formShows(false);

            expect(
                zIndexOf(dockStyles()["visual-builder__panel-toggle"])
            ).toBeGreaterThan(
                zIndexOf(visualBuilderStyles()["visual-builder__hover-outline"])
            );
        });

        test("looks like Start Editing, as an icon with no label", () => {
            dockPanel(PANEL_URL);
            formShows(false);

            expect(
                toggle().classList.contains(
                    visualBuilderStyles()["visual-builder__start-editing-btn"]
                )
            ).toBe(true);
            expect(toggle().querySelector("svg")).not.toBeNull();
            expect(toggle().textContent?.trim()).toBe("");
        });

        test.each(["top-left", "top-right", "bottom-left"] as const)(
            "sits where the site placed Start Editing (%s)",
            (position) => {
                Config.set("editInVisualBuilderButton.position", position);

                dockPanel(PANEL_URL);

                expect(
                    toggle().classList.contains(
                        visualBuilderStyles()[
                            `visual-builder__start-editing-btn__${position}`
                        ]
                    )
                ).toBe(true);
            }
        );

        test("sits bottom right by default, as Start Editing does", () => {
            dockPanel(PANEL_URL);

            expect(
                toggle().classList.contains(
                    visualBuilderStyles()[
                        "visual-builder__start-editing-btn__bottom-right"
                    ]
                )
            ).toBe(true);
        });

        test("never shows on a site that turned Start Editing off; the canvas Form button still opens the form", () => {
            Config.set("editInVisualBuilderButton.enable", false);
            dockPanel(PANEL_URL);

            formShows(false);

            expect(toggle()).toBeNull();
        });

        test("hides while the form shows", () => {
            dockPanel(PANEL_URL);

            formShows(true);

            expect(toggle().hidden).toBe(true);
        });

        test("asks the panel, and only the panel's origin, to open its form", () => {
            dockPanel(PANEL_URL);
            formShows(false);
            const post = vi
                .spyOn(panels()[0].contentWindow!, "postMessage")
                .mockImplementation(() => {});

            toggle().click();

            expect(post).toHaveBeenCalledWith(
                { source: "cs-builder-host", type: "open-form" },
                "https://visual-builder.contentstack.com"
            );
        });
    });

    // The panel's own collapse arrow would sit inside its frame; the page draws it on the panel's edge instead.
    describe("the close arrow, on the panel's edge", () => {
        const arrow = () =>
            document.querySelector<HTMLButtonElement>(
                "button.visual-builder__panel-close"
            )!;
        const modal = (open: boolean) =>
            window.dispatchEvent(
                new MessageEvent("message", {
                    data: {
                        source: "cs-builder-panel",
                        type: "modal-visibility",
                        open,
                    },
                    source: panels()[0].contentWindow,
                })
            );

        test("shows only while the form is open", () => {
            dockPanel(PANEL_URL);
            expect(arrow().hidden).toBe(true);

            formShows(true);
            expect(arrow().hidden).toBe(false);
            expect(arrow().getAttribute("aria-label")).toBeTruthy();
            expect(arrow().querySelector("svg")).not.toBeNull();

            formShows(false);
            expect(arrow().hidden).toBe(true);
        });

        test("sits on the panel's left edge, and follows it when the panel is resized", () => {
            dockPanel(PANEL_URL);
            formShows(true);

            expect(arrow().style.right).toBe("472px");
        });

        test("hides while a modal covers the window", () => {
            dockPanel(PANEL_URL);
            formShows(true);

            modal(true);

            expect(arrow().hidden).toBe(true);
        });

        test("asks the panel, and only the panel's origin, to close its form", () => {
            dockPanel(PANEL_URL);
            formShows(true);
            const post = vi
                .spyOn(panels()[0].contentWindow!, "postMessage")
                .mockImplementation(() => {});

            arrow().click();

            expect(post).toHaveBeenCalledWith(
                { source: "cs-builder-host", type: "close-form" },
                "https://visual-builder.contentstack.com"
            );
        });
    });

    describe("the page's builder treats the dock as off the page", () => {
        const handle = () =>
            document.querySelector(".visual-builder__panel-resize-handle")!;
        const pageEvents = () => {
            const seen: string[] = [];
            const root = document.documentElement;
            const log = (e: Event) => e.target === root && seen.push(e.type);
            root.addEventListener("mouseleave", log);
            root.addEventListener("mouseenter", log);
            return seen;
        };
        const moveOver = (target: Element) =>
            target.dispatchEvent(
                new MouseEvent("mousemove", { bubbles: true })
            );
        /** The page gets no events over the panel's frame, so the panel reports it. */
        const panelSays = (source: Window | null = panels()[0].contentWindow) =>
            window.dispatchEvent(
                new MessageEvent("message", {
                    data: {
                        source: "cs-builder-panel",
                        type: "pointer-over-panel",
                    },
                    source,
                })
            );

        test("hides the page's cursor and outlines when the panel says the pointer is over it", () => {
            dockPanel(PANEL_URL);
            const seen = pageEvents();

            panelSays();

            expect(seen).toEqual(["mouseleave"]);
        });

        test("ignores that from any window but the panel", () => {
            dockPanel(PANEL_URL);
            const seen = pageEvents();

            panelSays(window);

            expect(seen).toEqual([]);
        });

        test("hides them from the resize handle on, which reaches over the page's edge", () => {
            dockPanel(PANEL_URL);
            const seen = pageEvents();

            moveOver(handle());

            expect(seen).toEqual(["mouseleave"]);
        });

        test("hides them over the open button too, which sits on the page", () => {
            dockPanel(PANEL_URL);
            formShows(false);
            const seen = pageEvents();

            // The button holds an icon, so the move lands on its svg.
            moveOver(toggle().querySelector("svg")!);

            expect(seen).toEqual(["mouseleave"]);
        });

        test("shows the clickable pointer on the open button", () => {
            dockPanel(PANEL_URL);

            expect(
                toggle().classList.contains(
                    dockStyles()["visual-builder__panel-toggle"]
                )
            ).toBe(true);
            const rules = [...document.querySelectorAll("style#_goober")]
                .map((style) => style.textContent)
                .join("")
                .replace(/\s/g, "");
            expect(rules).toContain(
                `.${dockStyles()["visual-builder__panel-toggle"]}{cursor:pointer`
            );
        });

        test("brings them back on the next move over the page", () => {
            dockPanel(PANEL_URL);
            const seen = pageEvents();
            panelSays();

            moveOver(document.body);

            expect(seen).toEqual(["mouseleave", "mouseenter"]);
        });

        test("leaves moves within the page alone", () => {
            dockPanel(PANEL_URL);
            const seen = pageEvents();

            moveOver(document.body);
            moveOver(document.body);

            expect(seen).toEqual([]);
        });
    });
});
