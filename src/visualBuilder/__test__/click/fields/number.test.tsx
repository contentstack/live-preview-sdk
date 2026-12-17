import { fireEvent, screen, waitFor } from "@testing-library/preact";
import "@testing-library/jest-dom";
import { getFieldSchemaMap } from "../../../../__test__/data/fieldSchemaMap";
import Config from "../../../../configManager/configManager";
import { VISUAL_BUILDER_FIELD_TYPE_ATTRIBUTE_KEY } from "../../../utils/constants";
import { FieldSchemaMap } from "../../../utils/fieldSchemaMap";
import { getDOMEditStack } from "../../../utils/getCsDataOfElement";
import visualBuilderPostMessage from "../../../utils/visualBuilderPostMessage";
import { Mock, vi } from "vitest";
import { VisualBuilderPostMessageEvents } from "../../../utils/types/postMessage.types";
import { VisualBuilder } from "../../../index";
import { triggerAndWaitForClickAction } from "../../../../__test__/utils";

const EXAMPLE_STAGE_NAME = "Example Stage";

const VALUES = {
    number: "10.5",
};

vi.mock("../../../../common/inIframe", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../../../common/inIframe")>()),
    inIframe: () => true,
}));

vi.mock("../../../components/FieldToolbar", () => {
    return {
        default: () => {
            return <div>Field Toolbar</div>;
        },
    };
});

vi.mock("../../../components/fieldLabelWrapper", () => {
    return {
        default: () => {
            return (
                <div data-testid="mock-field-label-wrapper">Field Label</div>
            );
        },
    };
});

vi.mock("../../../utils/visualBuilderPostMessage", async () => {
    const { getAllContentTypes } = await vi.importActual<
        typeof import("../../../../__test__/data/contentType")
    >("../../../../__test__/data/contentType");
    const contentTypes = getAllContentTypes();
    return {
        __esModule: true,
        default: {
            send: vi.fn().mockImplementation((eventName: string) => {
                if (eventName === "init")
                    return Promise.resolve({
                        contentTypes,
                    });
                return Promise.resolve();
            }),
            on: vi.fn(),
        },
    };
});

vi.mock("../../../../utils/index.ts", async () => {
    const actual = await vi.importActual("../../../../utils");
    return {
        __esModule: true,
        ...actual,
        isOpenInBuilder: vi.fn().mockReturnValue(true),
    };
});

describe("When an element is clicked in visual builder mode", () => {
    beforeAll(async () => {
        FieldSchemaMap.setFieldSchema(
            "all_fields",
            getFieldSchemaMap().all_fields
        );
        vi.spyOn(
            document.documentElement,
            "clientWidth",
            "get"
        ).mockReturnValue(100);
        vi.spyOn(
            document.documentElement,
            "clientHeight",
            "get"
        ).mockReturnValue(100);
        vi.spyOn(document.body, "scrollHeight", "get").mockReturnValue(100);

        Config.reset();
        Config.set("mode", 2);
    });

    afterAll(() => {
        vi.clearAllMocks();
        document.body.innerHTML = "";

        Config.reset();
    });

    describe("number field", () => {
        let numberField: HTMLParagraphElement;
        let visualBuilder: VisualBuilder;

        beforeAll(async () => {
            (visualBuilderPostMessage?.send as Mock).mockImplementation(
                (eventName: string) => {
                    if (
                        eventName ===
                        VisualBuilderPostMessageEvents.GET_FIELD_DATA
                    ) {
                        return Promise.resolve({
                            fieldData: VALUES.number,
                        });
                    } else if (
                        eventName ===
                        VisualBuilderPostMessageEvents.GET_FIELD_DISPLAY_NAMES
                    ) {
                        return Promise.resolve({
                            "all_fields.bltapikey.en-us.number": "Number",
                        });
                    } else if (
                        eventName ===
                        VisualBuilderPostMessageEvents.GET_WORKFLOW_STAGE_DETAILS
                    ) {
                        return Promise.resolve({
                            stage: { name: EXAMPLE_STAGE_NAME },
                            permissions: {
                                entry: {
                                    update: true,
                                },
                            },
                        });
                    }
                    return Promise.resolve({});
                }
            );

            numberField = document.createElement("p");
            numberField.setAttribute(
                "data-cslp",
                "all_fields.bltapikey.en-us.number"
            );
            numberField.textContent = `${VALUES.number}`;

            document.body.appendChild(numberField);

            visualBuilder = new VisualBuilder();
            await triggerAndWaitForClickAction(
                visualBuilderPostMessage,
                numberField
            );
        });

        afterAll(() => {
            visualBuilder.destroy();
        });

        // Common tests (field type, overlay, dropdown, focus message) are covered in all-click.test.tsx
        // Only testing unique behavior: number fields have contenteditable (they're in ALLOWED_INLINE_EDITABLE_FIELD)
        test("should contain a contenteditable attribute", () => {
            // Number fields are editable inline, so they should have contenteditable
            expect(numberField).toHaveAttribute("contenteditable");
        });
    });

    describe("number field (multiple)", () => {
        let container: HTMLDivElement;
        let firstNumberField: HTMLParagraphElement;
        let secondNumberField: HTMLParagraphElement;
        let visualBuilder: VisualBuilder;

        beforeAll(async () => {
            (visualBuilderPostMessage?.send as Mock).mockImplementation(
                (eventName: string, args) => {
                    if (
                        eventName ===
                        VisualBuilderPostMessageEvents.GET_FIELD_DATA
                    ) {
                        const values: Record<string, any> = {
                            number_multiple_: ["9", "12"],
                            "number_multiple_.0": "9",
                            "number_multiple_.1": "12",
                        };
                        return Promise.resolve({
                            fieldData: values[args.entryPath],
                        });
                    } else if (
                        eventName ===
                        VisualBuilderPostMessageEvents.GET_WORKFLOW_STAGE_DETAILS
                    ) {
                        return Promise.resolve({
                            stage: { name: EXAMPLE_STAGE_NAME },
                            permissions: {
                                entry: {
                                    update: true,
                                },
                            },
                        });
                    } else if (
                        eventName ===
                        VisualBuilderPostMessageEvents.GET_RESOLVED_VARIANT_PERMISSIONS
                    ) {
                        return Promise.resolve({
                            update: true,
                        });
                    }
                    return Promise.resolve({});
                }
            );

            container = document.createElement("div");
            container.setAttribute(
                "data-cslp",
                "all_fields.bltapikey.en-us.number_multiple_"
            );

            firstNumberField = document.createElement("p");
            firstNumberField.textContent = "9";
            firstNumberField.setAttribute(
                "data-cslp",
                "all_fields.bltapikey.en-us.number_multiple_.0"
            );

            secondNumberField = document.createElement("p");
            secondNumberField.textContent = "12";
            secondNumberField.setAttribute(
                "data-cslp",
                "all_fields.bltapikey.en-us.number_multiple_.1"
            );

            container.appendChild(firstNumberField);
            container.appendChild(secondNumberField);
            document.body.appendChild(container);

            visualBuilder = new VisualBuilder();
            await triggerAndWaitForClickAction(
                visualBuilderPostMessage,
                container
            );
        });

        afterAll(() => {
            visualBuilder.destroy();
        });

        // Common tests (field type, overlay, dropdown, focus message) are covered in all-click.test.tsx
        // Only testing unique behavior: number fields don't have contenteditable even on children
        test("neither container nor children should contain a contenteditable attribute", () => {
            // Number fields don't have contenteditable (they're input type=number)
            fireEvent.click(container);
            expect(container).not.toHaveAttribute("contenteditable");

            fireEvent.click(container.children[0]);
            expect(container.children[0]).not.toHaveAttribute(
                "contenteditable"
            );

            fireEvent.click(container.children[1]);
            expect(container.children[1]).not.toHaveAttribute(
                "contenteditable"
            );
        });
    });
});
