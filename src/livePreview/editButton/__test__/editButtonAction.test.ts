import {
    NO_ACK_REJECTION,
    NOT_PINNED_REJECTION,
    expectNoUnhandledRejection,
    rejectSendWithNotPinned,
} from "../../../__test__/notPinnedRejection";
import crypto from "crypto";
import { vi } from "vitest";
import { convertObjectToMinifiedString, sleep } from "../../../__test__/utils";
import Config from "../../../configManager/configManager";
import { PublicLogger } from "../../../logger/logger";
import { ILivePreviewWindowType } from "../../../types/types";
import { mockLivePreviewInitEventListener } from "../../__test__/mock";
import livePreviewPostMessage from "../../eventManager/livePreviewEventManager";
import { LIVE_PREVIEW_POST_MESSAGE_EVENTS } from "../../eventManager/livePreviewEventManager.constant";
import { LivePreviewEditButton } from "../editButton";
import LivePreview from "../../live-preview";
import { act } from "@testing-library/preact";

Object.defineProperty(globalThis, "crypto", {
    value: {
        getRandomValues: (arr: Array<any>) => crypto.randomBytes(arr.length),
    },
});

const TITLE_CSLP_TAG = "content-type-1.entry-uid-1.en-us.field-title";
const VARIANT_TITLE_CSLP_TAG =
    "v2:content-type-1.entry-uid-1_variant-uid-1.en-us.field-title";
const DESC_CSLP_TAG = "content-type-2.entry-uid-2.en-us.field-description";
const LINK_CSLP_TAG = "content-type-3.entry-uid-3.en-us.field-link";

describe("cslp tooltip", () => {
    beforeEach(() => {
        Config.reset();
        livePreviewPostMessage?.destroy({ soft: true });
        livePreviewPostMessage?.on(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.INIT,
            mockLivePreviewInitEventListener
        );

        const titlePara = document.createElement("h3");
        titlePara.setAttribute("data-cslp", TITLE_CSLP_TAG);
        titlePara.setAttribute("data-test-id", "title-para");

        const variantTitlePara = document.createElement("h3");
        variantTitlePara.setAttribute("data-cslp", VARIANT_TITLE_CSLP_TAG);
        variantTitlePara.setAttribute("data-test-id", "title-variant-para");

        const descPara = document.createElement("p");
        descPara.setAttribute("data-cslp", DESC_CSLP_TAG);
        descPara.setAttribute("data-test-id", "desc-para");

        const linkPara = document.createElement("a");
        linkPara.setAttribute("data-cslp", LINK_CSLP_TAG);
        linkPara.setAttribute("href", "https://www.example.com");
        linkPara.setAttribute("data-test-id", "link-para");

        document.body.appendChild(titlePara);
        document.body.appendChild(variantTitlePara);
        document.body.appendChild(descPara);
        document.body.appendChild(linkPara);

        Config.set("windowType", ILivePreviewWindowType.PREVIEW);
    });

    afterEach(() => {
        document.getElementsByTagName("html")[0].innerHTML = "";
    });

    afterAll(() => {
        Config.reset();
        livePreviewPostMessage?.destroy({ soft: true });
    });

    test("should get value of cslp-tooltip into current-data-cslp when tag is hovered", () => {
        new LivePreviewEditButton();

        const tooltip = document.querySelector(
            "[data-test-id='cs-cslp-tooltip']"
        );

        const titlePara = document.querySelector("[data-test-id='title-para']");
        const descPara = document.querySelector("[data-test-id='desc-para']");

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(null);

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara?.dispatchEvent(hoverEvent);

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(TITLE_CSLP_TAG);

        descPara?.dispatchEvent(hoverEvent);

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(DESC_CSLP_TAG);
    });

    test("should change the button to single when hovered again to element without href", () => {
        new LivePreviewEditButton();

        const tooltip = document.querySelector(
            "[data-test-id='cs-cslp-tooltip']"
        );

        const titlePara = document.querySelector("[data-test-id='title-para']");
        const linkPara = document.querySelector("[data-test-id='link-para']");

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara?.dispatchEvent(hoverEvent);

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(TITLE_CSLP_TAG);

        linkPara?.dispatchEvent(hoverEvent);

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(LINK_CSLP_TAG);

        titlePara?.dispatchEvent(hoverEvent);

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(TITLE_CSLP_TAG);
    });

    test("should stick to top when element is above the viewport", () => {
        new LivePreviewEditButton();

        const tooltip = document.querySelector(
            "[data-test-id='cs-cslp-tooltip']"
        ) as HTMLDivElement;

        const titlePara = document.querySelector(
            "[data-test-id='title-para']"
        ) as HTMLHeadingElement;
        const descPara = document.querySelector(
            "[data-test-id='desc-para']"
        ) as HTMLParagraphElement;

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara.getBoundingClientRect = vi.fn(() => ({
            x: 50,
            y: 50,
            width: 50,
            height: 50,
            top: 50,
            right: 50,
            bottom: 50,
            left: 50,
        })) as any;

        titlePara?.dispatchEvent(hoverEvent);

        expect(tooltip.style.top).toBe("10px");

        const expectedTop = -5;

        descPara.getBoundingClientRect = vi.fn(() => ({
            bottom: 16,
            height: 21,
            left: 8,
            right: 46.25,
            top: expectedTop,
            width: 38.25,
            x: 8,
            y: expectedTop,
        })) as any;

        descPara?.dispatchEvent(hoverEvent);

        expect(tooltip.style.top).toBe(`${expectedTop}px`);
    });

    test("should redirect to page when edit tag button is clicked", () => {
        Config.replace({
            enable: true,
            stackDetails: {
                apiKey: "sample-api-key",
                environment: "sample-environment",
            },
        });
        new LivePreviewEditButton();

        const singularEditButton = document.querySelector(
            "[data-test-id='cslp-singular-edit-button']"
        ) as HTMLDivElement;

        const titlePara = document.querySelector("[data-test-id='title-para']");
        const descPara = document.querySelector("[data-test-id='desc-para']");

        vi.spyOn(window, "open").mockImplementation(
            (url?: string | URL, target?: string, features?: string) => {
                return {} as Window;
            }
        );

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara?.dispatchEvent(hoverEvent);

        singularEditButton?.click();

        const expectedRedirectUrl =
            "https://app.contentstack.com/#!/stack/sample-api-key/content-type/content-type-1/en-us/entry/entry-uid-1/edit?branch=main&preview-field=field-title&preview-locale=en-us&preview-environment=sample-environment&preview-url=http%3A%2F%2Flocalhost%3A3000%2F";

        expect(window.open).toHaveBeenCalledWith(expectedRedirectUrl, "_blank");

        descPara?.dispatchEvent(hoverEvent);
    });

    test("should send the instance path in preview-field when the redirect is for a group instance", () => {
        Config.replace({
            enable: true,
            stackDetails: {
                apiKey: "sample-api-key",
                environment: "sample-environment",
            },
        });
        const instancePara = document.createElement("div");
        instancePara.setAttribute(
            "data-cslp",
            "content-type-1.entry-uid-1.en-us.cards.1"
        );
        document.body.appendChild(instancePara);
        new LivePreviewEditButton();
        vi.spyOn(window, "open").mockImplementation(() => ({}) as Window);

        instancePara.dispatchEvent(
            new CustomEvent("mouseover", { bubbles: true })
        );
        (
            document.querySelector(
                "[data-test-id='cslp-singular-edit-button']"
            ) as HTMLDivElement
        ).click();

        expect(window.open).toHaveBeenCalledWith(
            expect.stringContaining("&preview-field=cards.1&"),
            "_blank"
        );
    });

    test("should redirect to page when edit tag button is clicked with added branch", () => {
        Config.replace({
            enable: true,
            stackDetails: {
                apiKey: "sample-api-key",
                environment: "sample-environment",
                branch: "dev",
            },
        });
        new LivePreviewEditButton();
        
        const singularEditButton = document.querySelector(
            "[data-test-id='cslp-singular-edit-button']"
        ) as HTMLDivElement;

        const titlePara = document.querySelector("[data-test-id='title-para']");
        const descPara = document.querySelector("[data-test-id='desc-para']");

        vi.spyOn(window, "open").mockImplementation(
            (url?: string | URL, target?: string, features?: string) => {
                return {} as Window;
            }
        );

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara?.dispatchEvent(hoverEvent);

        singularEditButton?.click();

        const expectedRedirectUrl =
            "https://app.contentstack.com/#!/stack/sample-api-key/content-type/content-type-1/en-us/entry/entry-uid-1/edit?branch=dev&preview-field=field-title&preview-locale=en-us&preview-environment=sample-environment&preview-url=http%3A%2F%2Flocalhost%3A3000%2F";

        expect(window.open).toHaveBeenCalledWith(expectedRedirectUrl, "_blank");

        descPara?.dispatchEvent(hoverEvent);
    });

    test("should redirect to page when edit tag button is clicked for variant field", () => {
        Config.replace({
            enable: true,
            stackDetails: {
                apiKey: "sample-api-key",
                environment: "sample-environment",
                branch: "dev",
            },
        });
        new LivePreviewEditButton();

        const singularEditButton = document.querySelector(
            "[data-test-id='cslp-singular-edit-button']"
        ) as HTMLDivElement;

        const variantTitlePara = document.querySelector(
            "[data-test-id='title-variant-para']"
        );
        const descPara = document.querySelector("[data-test-id='desc-para']");

        vitest.spyOn(window, "open").mockImplementation(
            (url?: string | URL, target?: string, features?: string) => {
                return {} as Window;
            }
        );

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        variantTitlePara?.dispatchEvent(hoverEvent);

        singularEditButton?.click();

        const expectedRedirectUrl =
            "https://app.contentstack.com/#!/stack/sample-api-key/content-type/content-type-1/en-us/entry/entry-uid-1/variant/variant-uid-1/edit?branch=dev&preview-field=field-title&preview-locale=en-us&preview-environment=sample-environment&preview-url=http%3A%2F%2Flocalhost%3A3000%2F";

        expect(window.open).toHaveBeenCalledWith(expectedRedirectUrl, "_blank");

        descPara?.dispatchEvent(hoverEvent);
    });

    test("should throw error when edit tag is used without apiKey", () => {
        new LivePreviewEditButton();

        const singularEditButton = document.querySelector(
            "[data-test-id='cslp-singular-edit-button']"
        ) as HTMLDivElement;

        const titlePara = document.querySelector("[data-test-id='title-para']");
        const descPara = document.querySelector("[data-test-id='desc-para']");

        const spiedConsole = vi.spyOn(PublicLogger, "error");

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara?.dispatchEvent(hoverEvent);

        singularEditButton?.click();

        const outputErrorLog = (spiedConsole.mock.calls[0] as any[])[0];
        const sanitizedErrorMessage =
            convertObjectToMinifiedString(outputErrorLog);
        const expectedErrorLog =
            "To use edit tags, you must provide the stack API key. Specify the API key while initializing the Live Preview SDK.  ContentstackLivePreview.init({  ...,  stackDetails: {  apiKey: 'your-api-key'  },  ...  })";

        expect(sanitizedErrorMessage).toEqual(expectedErrorLog);

        descPara?.dispatchEvent(hoverEvent);
        spiedConsole.mockReset();
    });

    test("should throw error when edit tag is used without environment", () => {
        Config.replace({
            enable: true,
            stackDetails: {
                apiKey: "Your-api-key",
            },
        });
        new LivePreviewEditButton();

        const singularEditButton = document.querySelector(
            "[data-test-id='cslp-singular-edit-button']"
        ) as HTMLDivElement;

        const titlePara = document.querySelector("[data-test-id='title-para']");
        const descPara = document.querySelector("[data-test-id='desc-para']");

        const spiedConsole = vi.spyOn(PublicLogger, "error");

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara?.dispatchEvent(hoverEvent);

        singularEditButton?.click();

        const outputErrorLog = (spiedConsole.mock.calls[0] as any[])[0];
        const sanitizedErrorMessage =
            convertObjectToMinifiedString(outputErrorLog);
        const expectedErrorLog =
            "To use edit tags, you must provide the preview environment. Specify the preview environment while initializing the Live Preview SDK.  ContentstackLivePreview.init({  ...,  stackDetails: {  environment: 'Your-environment'  },  ...  })";
        expect(sanitizedErrorMessage).toEqual(expectedErrorLog);

        descPara?.dispatchEvent(hoverEvent);
    });

    test("should create multiple button when hover on a link", () => {
        new LivePreviewEditButton();

        const link = document.querySelector("[data-test-id='link-para']");

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        link?.dispatchEvent(hoverEvent);

        const multipleEditButton = document.querySelector(
            "[data-test-id='cslp-multiple-edit-button']"
        );

        expect(multipleEditButton).toBeTruthy();
    });

    test("should have current-href when hover upon a link", () => {
        new LivePreviewEditButton();

        const link = document.querySelector("[data-test-id='link-para']");

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        link?.dispatchEvent(hoverEvent);

        const multipleEditButton = document.querySelector(
            "[data-test-id='cs-cslp-tooltip']"
        );

        expect(multipleEditButton?.getAttribute("current-href")).toBe(
            "https://www.example.com"
        );
    });

    test("should move class to another element when that element is hovered", async () => {
        new LivePreviewEditButton();

        const editButtonTooltip = document.querySelector(
            "[data-test-id='cs-cslp-tooltip']"
        );
        const titlePara = document.querySelector("[data-test-id='title-para']");
        const descPara = document.querySelector("[data-test-id='desc-para']");

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara?.dispatchEvent(hoverEvent);
        expect(editButtonTooltip).toHaveAttribute(
            "current-data-cslp",
            TITLE_CSLP_TAG
        );

        descPara?.dispatchEvent(hoverEvent);
        expect(editButtonTooltip).toHaveAttribute(
            "current-data-cslp",
            DESC_CSLP_TAG
        );
    });

    test("should redirect to link when multiple Tooltip is clicked", () => {
        const { location } = window;
        new LivePreviewEditButton();

        const linkPara = document.querySelector("[data-test-id='link-para']");

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        const mockAssign = vi.fn();

        const locationSpy = vi
            .spyOn(window, "location", "get")
            .mockImplementation(() => {
                const mockLocation: Location = JSON.parse(
                    JSON.stringify(location)
                );
                mockLocation.assign = mockAssign;
                return mockLocation;
            });

        linkPara?.dispatchEvent(hoverEvent);

        const linkButton = document.querySelector(
            "[data-test-id='cslp-multiple-external-link-button']"
        ) as HTMLDivElement;

        linkButton?.click();

        expect(mockAssign).toHaveBeenCalledWith("https://www.example.com");

        locationSpy.mockRestore();
    });
    it("handles a NOT_PINNED rejection of the scroll postMessage without an unhandled rejection", async () => {
        const { location } = window;
        vi.spyOn(window, "location", "get").mockImplementation(() => {
            const mockLocation = JSON.parse(JSON.stringify(location));
            mockLocation.href = "https://example.com";
            return mockLocation;
        });
        vi.spyOn(window, "top", "get").mockImplementation(() => {
            const mockLocation = JSON.parse(JSON.stringify(location));
            mockLocation.href = "https://example1.com";
            return mockLocation;
        });
        const target = document.createElement("div");
        target.setAttribute(
            "data-cslp",
            "content-type-1.entry-uid-1.en-us.field-title"
        );
        document.body.appendChild(target);
        new LivePreviewEditButton();
        if (!livePreviewPostMessage) {
            throw new Error("livePreviewPostMessage is not defined");
        }
        const { restore, rejected } =
            rejectSendWithNotPinned(livePreviewPostMessage);

        try {
            await expectNoUnhandledRejection(() => {
                target.dispatchEvent(
                    new CustomEvent("mouseover", { bubbles: true })
                );
                (
                    document.querySelector(
                        "[data-test-id='cslp-singular-edit-button']"
                    ) as HTMLDivElement
                )?.click();
            });
        } finally {
            restore();
        }

        expect(rejected).toEqual(["scroll"]);
    });

    async function clickEditButtonWithScrollRejecting(rejection: unknown) {
        const { location } = window;
        vi.spyOn(window, "location", "get").mockImplementation(() => {
            const mockLocation = JSON.parse(JSON.stringify(location));
            mockLocation.href = "https://example.com";
            return mockLocation;
        });
        vi.spyOn(window, "top", "get").mockImplementation(() => {
            const mockLocation = JSON.parse(JSON.stringify(location));
            mockLocation.href = "https://example1.com";
            return mockLocation;
        });
        const target = document.createElement("div");
        target.setAttribute(
            "data-cslp",
            "content-type-1.entry-uid-1.en-us.field-title"
        );
        document.body.appendChild(target);
        new LivePreviewEditButton();
        const send = vi
            .spyOn(livePreviewPostMessage!, "send")
            .mockRejectedValue(rejection);
        target.dispatchEvent(new CustomEvent("mouseover", { bubbles: true }));
        (
            document.querySelector(
                "[data-test-id='cslp-singular-edit-button']"
            ) as HTMLDivElement
        )?.click();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(send).toHaveBeenCalledWith("scroll", expect.anything());
    }

    it.each([
        ["not pinned", NOT_PINNED_REJECTION],
        ["no ACK", NO_ACK_REJECTION],
    ])(
        "does not log a %s rejection of the scroll postMessage",
        async (_name, rejection) => {
            const warn = vi
                .spyOn(PublicLogger, "warn")
                .mockImplementation(() => {});

            await clickEditButtonWithScrollRejecting(rejection);

            expect(warn).not.toHaveBeenCalled();
        }
    );

    it("logs any other rejection of the scroll postMessage", async () => {
        const warn = vi
            .spyOn(PublicLogger, "warn")
            .mockImplementation(() => {});
        const failure = new Error("closed");

        await clickEditButtonWithScrollRejecting(failure);

        expect(warn).toHaveBeenCalledWith(
            "Failed to send post message",
            failure
        );
    });

    test.each([
        ["a single field", "field-title", "field-title"],
        ["a group instance", "cards.1", "cards"],
        [
            "an instance in a block",
            "sections.0.card.items.1",
            "sections.0.card.items",
        ],
        ["a field in an instance", "cards.1.blurb", "cards.1.blurb"],
    ])(
        "should send the field and instance path for %s in the scroll postMessage inside an iframe",
        (_kind, path, field) => {
            const { location } = window;
            const locationSpy = vi
                .spyOn(window, "location", "get")
                .mockImplementation(() => {
                    const mockLocation = JSON.parse(JSON.stringify(location));
                    mockLocation.href = "https://example.com";
                    return mockLocation;
                });
            const topLocationSpy = vi
                .spyOn(window, "top", "get")
                .mockImplementation(() => {
                    const mockLocation = JSON.parse(JSON.stringify(location));
                    mockLocation.href = "https://example1.com";
                    return mockLocation;
                });
            const instancePara = document.createElement("div");
            instancePara.setAttribute(
                "data-cslp",
                `content-type-1.entry-uid-1.en-us.${path}`
            );
            document.body.appendChild(instancePara);

            new LivePreviewEditButton();
            if (!livePreviewPostMessage) {
                throw new Error("livePreviewPostMessage is not defined");
            }
            const spiedPostMessage = vi.spyOn(livePreviewPostMessage, "send");

            instancePara.dispatchEvent(
                new CustomEvent("mouseover", { bubbles: true })
            );
            (
                document.querySelector(
                    "[data-test-id='cslp-singular-edit-button']"
                ) as HTMLDivElement
            )?.click();

            expect(spiedPostMessage).toHaveBeenCalledWith("scroll", {
                field,
                instancePath: path,
                content_type_uid: "content-type-1",
                entry_uid: "entry-uid-1",
                locale: "en-us",
            });

            locationSpy.mockRestore();
            topLocationSpy.mockRestore();
            spiedPostMessage.mockRestore();
        }
    );

    test("should disable the edit button when the editButton config is disabled", async () => {
        Config.replace({
            enable: true,
            editButton: {
                enable: false,
            },
        });
        new LivePreviewEditButton();

        const tooltip = document.querySelector(
            "[data-test-id='cs-cslp-tooltip']"
        );

        const titlePara = document.querySelector("[data-test-id='title-para']");
        const descPara = document.querySelector("[data-test-id='desc-para']");

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(undefined);

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara?.dispatchEvent(hoverEvent);

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(undefined);

        descPara?.dispatchEvent(hoverEvent);

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(undefined);
    });

    test("should disable the edit button even with the query parameter if includeByQueryParameter is false", async () => {
        const { location } = window;

        const locationSpy = vi
            .spyOn(window, "location", "get")
            .mockImplementation(() => {
                const mockLocation = JSON.parse(JSON.stringify(location));
                mockLocation.href = "https://example.com?cslp-buttons=true";
                return mockLocation;
            });

        Config.replace({
            enable: true,
            editButton: {
                enable: true,
                exclude: [
                    "outsideLivePreviewPortal",
                    "insideLivePreviewPortal",
                ],
                includeByQueryParameter: false,
            },
        });

        LivePreviewEditButton.livePreviewEditButton =
            new LivePreviewEditButton();

        const tooltip = document.querySelector(
            "[data-test-id='cs-cslp-tooltip']"
        );

        const titlePara = document.querySelector("[data-test-id='title-para']");
        const descPara = document.querySelector("[data-test-id='desc-para']");

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(undefined);

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        titlePara?.dispatchEvent(hoverEvent);

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(undefined);

        descPara?.dispatchEvent(hoverEvent);

        expect(tooltip?.getAttribute("current-data-cslp")).toBe(undefined);

        locationSpy.mockRestore();
    });

    test("should re-render the edit button tooltip if not already available even when edit button is enabled", async () => {
        Config.replace({
            enable: true,
            editButton: {
                enable: true,
            },
        });
        new LivePreview();

        const tooltip = document.querySelector(
            "[data-test-id='cs-cslp-tooltip']"
        );
        const tooltipParent = tooltip?.parentNode;
        // deleting the tooltip
        tooltipParent?.removeChild(tooltip as Node);

        expect(
            document.querySelector("[data-test-id='cs-cslp-tooltip']")
        ).toBeNull();

        const titlePara = document.querySelector("[data-test-id='title-para']");
        const descPara = document.querySelector("[data-test-id='desc-para']");

        const hoverEvent = new CustomEvent("mouseover", {
            bubbles: true,
        });

        await act(async () => {
            titlePara?.dispatchEvent(hoverEvent);
        })

        expect(document.getElementById('cslp-tooltip')).toHaveAttribute('current-data-cslp', TITLE_CSLP_TAG);

        descPara?.dispatchEvent(hoverEvent);

        expect(document.getElementById('cslp-tooltip')).toHaveAttribute('current-data-cslp', DESC_CSLP_TAG);
    });
});

describe("LivePreviewEditButton — overlayPropagation mousemove listener", () => {
    beforeEach(() => {
        Config.reset();
        document.body.innerHTML = "";
        Config.set("editButton", {
            enable: true,
            exclude: [],
            position: "top",
            includeByQueryParameter: true,
        });
        Config.set("windowType", ILivePreviewWindowType.PREVIEW);
    });

    afterEach(() => {
        LivePreviewEditButton.livePreviewEditButton?.destroy();
        LivePreviewEditButton.livePreviewEditButton = null;
        document.body.innerHTML = "";
        Config.reset();
        vi.restoreAllMocks();
    });

    test("does NOT add mousemove listener when overlayPropagation is disabled", () => {
        Config.set("overlayPropagation", { enable: false });
        const addSpy = vi.spyOn(window, "addEventListener");

        new LivePreviewEditButton();

        const mousemoveCalls = addSpy.mock.calls.filter(
            ([event]) => event === "mousemove"
        );
        expect(mousemoveCalls).toHaveLength(0);
    });

    test("adds mousemove listener when overlayPropagation is enabled", () => {
        Config.set("overlayPropagation", { enable: true });
        const addSpy = vi.spyOn(window, "addEventListener");

        new LivePreviewEditButton();

        const mousemoveCalls = addSpy.mock.calls.filter(
            ([event]) => event === "mousemove"
        );
        expect(mousemoveCalls).toHaveLength(1);
    });

    test("removes mousemove listener on destroy", () => {
        Config.set("overlayPropagation", { enable: true });
        const removeSpy = vi.spyOn(window, "removeEventListener");

        const btn = new LivePreviewEditButton();
        btn.destroy();

        const mousemoveCalls = removeSpy.mock.calls.filter(
            ([event]) => event === "mousemove"
        );
        expect(mousemoveCalls).toHaveLength(1);
    });
});
