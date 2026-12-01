import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import {
    handleIndividualFields,
    cleanIndividualFieldResidual,
} from "../handleIndividualFields";
import { VisualBuilderCslpEventDetails } from "../../types/visualBuilder.types";
import { FieldSchemaMap } from "../fieldSchemaMap";
import { getFieldData } from "../getFieldData";
import { getFieldType } from "../getFieldType";
import { isFieldDisabled } from "../isFieldDisabled";
import {
    handleAddButtonsForMultiple,
    removeAddInstanceButtons,
} from "../multipleElementAddButton";
import { VisualBuilderPostMessageEvents } from "../types/postMessage.types";
import visualBuilderPostMessage from "../visualBuilderPostMessage";
import { VisualBuilder } from "../..";
import { act } from "@testing-library/preact";
import { VISUAL_BUILDER_FIELD_TYPE_ATTRIBUTE_KEY } from "../constants";
import { FieldDataType } from "../types/index.types";
import {
    clearAllEntryFieldLockInfo,
    setEntryEditRestriction,
} from "../fieldLockStore";

vi.mock("../fieldSchemaMap");
vi.mock("../getFieldData");
vi.mock("../getFieldType");
vi.mock("../isFieldDisabled");
vi.mock("../multipleElementAddButton");
vi.mock("../updateFocussedState");
vi.mock("../visualBuilderPostMessage");

describe("handleIndividualFields", () => {
    afterEach(clearAllEntryFieldLockInfo);
    let eventDetails: VisualBuilderCslpEventDetails;
    let elements: {
        visualBuilderContainer: HTMLDivElement;
        resizeObserver: ResizeObserver;
        lastEditedField: Element | null;
    };

    beforeEach(() => {
        eventDetails = {
            // @ts-expect-error mocking only required properties
            fieldMetadata: {
                content_type_uid: "contentTypeUid",
                entry_uid: "entryUid",
                locale: "en-us",
                fieldPath: "fieldPath",
                fieldPathWithIndex: "fieldPathWithIndex",
                instance: {
                    fieldPathWithIndex: "fieldPathWithIndex.0",
                },
            },
            editableElement: document.createElement("div"),
        };

        elements = {
            visualBuilderContainer: document.createElement("div"),
            resizeObserver: new ResizeObserver(() => {}),
            lastEditedField: null,
        };

        vi.clearAllMocks();
    });

    it("does not stamp an editable field type on a hard-restricted field", async () => {
        clearAllEntryFieldLockInfo();
        setEntryEditRestriction(
            { entryUid: "entryUid", locale: "en-us" },
            "entryLocked"
        );
        vi.mocked(FieldSchemaMap.getFieldSchema).mockResolvedValue({
            data_type: "text",
        } as never);
        vi.mocked(getFieldData).mockResolvedValue("Accepted");
        vi.mocked(getFieldType).mockReturnValue(FieldDataType.SINGLELINE);
        vi.mocked(isFieldDisabled).mockReturnValue({ isDisabled: false, reason: "" });
        await handleIndividualFields(eventDetails, elements);
        expect(
            eventDetails.editableElement.hasAttribute(
                VISUAL_BUILDER_FIELD_TYPE_ATTRIBUTE_KEY
            )
        ).toBe(false);
        clearAllEntryFieldLockInfo();
    });

    it("should handle individual fields correctly", async () => {
        const fieldSchema = { data_type: "text", multiple: false };
        const expectedFieldData = "expectedFieldData";
        const fieldType = "text";
        const isDisabled = { isDisabled: false };

        (FieldSchemaMap.getFieldSchema as Mock).mockResolvedValue(fieldSchema);
        (getFieldData as Mock).mockResolvedValue(expectedFieldData);
        (getFieldType as Mock).mockReturnValue(fieldType);
        (isFieldDisabled as Mock).mockReturnValue(isDisabled);

        await act(async () => {
            await handleIndividualFields(eventDetails, elements);
        });

        expect(FieldSchemaMap.getFieldSchema).toHaveBeenCalledWith(
            "contentTypeUid",
            "fieldPath"
        );
        expect(getFieldData).toHaveBeenCalledWith(
            {
                content_type_uid: "contentTypeUid",
                entry_uid: "entryUid",
                locale: "en-us",
            },
            "fieldPathWithIndex"
        );
        expect(getFieldType).toHaveBeenCalledWith(fieldSchema);
        expect(isFieldDisabled).toHaveBeenCalledWith(
            fieldSchema,
            eventDetails,
            {
                update: true,
            },
            {
                create: true,
                read: true,
                update: true,
                delete: true,
                publish: true,
            },
            {
                permissions: {
                    entry: {
                        update: true,
                    },
                },
                stage: undefined,
            }
        );
        expect(
            eventDetails.editableElement.getAttribute(
                VISUAL_BUILDER_FIELD_TYPE_ATTRIBUTE_KEY
            )
        ).toBe(fieldType);
    });

    it("should handle multiple fields correctly", async () => {
        const fieldSchema = { data_type: "blocks", multiple: true };
        const expectedFieldData = ["data1", "data2"];
        const fieldType = "blocks";
        const isDisabled = { isDisabled: false };

        (FieldSchemaMap.getFieldSchema as Mock).mockResolvedValue(fieldSchema);
        (getFieldData as Mock).mockResolvedValue(expectedFieldData);
        (getFieldType as Mock).mockReturnValue(fieldType);
        (isFieldDisabled as Mock).mockReturnValue(isDisabled);

        await handleIndividualFields(eventDetails, elements);

        expect(handleAddButtonsForMultiple).toHaveBeenCalled();
    });

    it("should NOT call handleAddButtonsForMultiple for a multiple custom field instance", async () => {
        const fieldSchema = {
            extension_uid: "test_ext",
            field_metadata: { extension: true },
            data_type: "number",
            multiple: true,
        };
        const isDisabled = { isDisabled: false };

        (FieldSchemaMap.getFieldSchema as Mock).mockResolvedValue(fieldSchema);
        (getFieldData as Mock).mockResolvedValue([]);
        (getFieldType as Mock).mockReturnValue(FieldDataType.CUSTOM_FIELD);
        (isFieldDisabled as Mock).mockReturnValue(isDisabled);

        // Instance: different paths + valid index
        eventDetails.fieldMetadata.multipleFieldMetadata = {
            index: 0,
            parentDetails: { parentPath: "fieldPath", parentCslpValue: "" },
        };

        await handleIndividualFields(eventDetails, elements);

        expect(handleAddButtonsForMultiple).not.toHaveBeenCalled();
    });

    it("does not add instance buttons for a multiple Select", async () => {
        const fieldSchema = {
            data_type: "text",
            display_type: "dropdown",
            enum: { choices: [{ value: "a" }, { value: "b" }] },
            multiple: true,
        };

        (FieldSchemaMap.getFieldSchema as Mock).mockResolvedValue(fieldSchema);
        (getFieldData as Mock).mockResolvedValue(["a"]);
        (getFieldType as Mock).mockReturnValue(FieldDataType.SELECT);
        (isFieldDisabled as Mock).mockReturnValue({ isDisabled: false });

        await handleIndividualFields(eventDetails, elements);

        expect(handleAddButtonsForMultiple).not.toHaveBeenCalled();
    });

    it("still adds instance buttons for a multiple Taxonomy field", async () => {
        const fieldSchema = {
            data_type: "taxonomy",
            multiple: true,
            taxonomies: [{ taxonomy_uid: "colors" }],
        };

        (FieldSchemaMap.getFieldSchema as Mock).mockResolvedValue(fieldSchema);
        (getFieldData as Mock).mockResolvedValue([{ term_uid: "red" }]);
        (getFieldType as Mock).mockReturnValue(FieldDataType.TAXONOMY);
        (isFieldDisabled as Mock).mockReturnValue({ isDisabled: false });

        await handleIndividualFields(eventDetails, elements);

        expect(handleAddButtonsForMultiple).toHaveBeenCalled();
    });

    it("still adds instance buttons for a multiple single-line text", async () => {
        const fieldSchema = {
            data_type: "text",
            multiple: true,
        };

        (FieldSchemaMap.getFieldSchema as Mock).mockResolvedValue(fieldSchema);
        (getFieldData as Mock).mockResolvedValue(["a"]);
        (getFieldType as Mock).mockReturnValue(FieldDataType.SINGLELINE);
        (isFieldDisabled as Mock).mockReturnValue({ isDisabled: true });

        await handleIndividualFields(eventDetails, elements);

        expect(handleAddButtonsForMultiple).toHaveBeenCalled();
    });

    it("should handle inline editing for supported fields", async () => {
        const fieldSchema = {
            data_type: FieldDataType.SINGLELINE,
            multiple: false,
        };
        const expectedFieldData = "expectedFieldData";
        eventDetails.editableElement.textContent = expectedFieldData;
        const fieldType = FieldDataType.SINGLELINE;
        const isDisabled = { isDisabled: false };

        (FieldSchemaMap.getFieldSchema as Mock).mockResolvedValue(fieldSchema);
        (getFieldData as Mock).mockResolvedValue(expectedFieldData);
        (getFieldType as Mock).mockReturnValue(fieldType);
        (isFieldDisabled as Mock).mockReturnValue(isDisabled);

        await act(async () => {
            await handleIndividualFields(eventDetails, elements);
        });

        expect(
            eventDetails.editableElement.getAttribute(
                VISUAL_BUILDER_FIELD_TYPE_ATTRIBUTE_KEY
            )
        ).toBe(fieldType);
        expect(
            eventDetails.editableElement.getAttribute("contenteditable")
        ).toBe("true");
    });
});

describe("handleIndividualFields on a restricted entry", () => {
    it("does not make the field editable while its entry is restricted", async () => {
        clearAllEntryFieldLockInfo();
        setEntryEditRestriction(
            { entryUid: "entryUid", locale: "en-us" },
            "olderVersion"
        );
        const editableElement = document.createElement("div");
        editableElement.textContent = "value";
        (FieldSchemaMap.getFieldSchema as Mock).mockResolvedValue({
            data_type: FieldDataType.SINGLELINE,
            multiple: false,
        });
        (getFieldData as Mock).mockResolvedValue("value");
        (getFieldType as Mock).mockReturnValue(FieldDataType.SINGLELINE);
        (isFieldDisabled as Mock).mockReturnValue({ isDisabled: false });

        await act(async () => {
            await handleIndividualFields(
                {
                    // @ts-expect-error mocking only required properties
                    fieldMetadata: {
                        content_type_uid: "contentTypeUid",
                        entry_uid: "entryUid",
                        locale: "en-us",
                        fieldPath: "fieldPath",
                        fieldPathWithIndex: "fieldPathWithIndex",
                        instance: { fieldPathWithIndex: "fieldPathWithIndex.0" },
                    },
                    editableElement,
                },
                {
                    visualBuilderContainer: document.createElement("div"),
                    resizeObserver: new ResizeObserver(() => {}),
                    lastEditedField: null,
                }
            );
        });
        clearAllEntryFieldLockInfo();

        expect(editableElement.getAttribute("contenteditable")).not.toBe("true");
    });
});

describe("cleanIndividualFieldResidual", () => {
    let elements: {
        overlayWrapper: HTMLDivElement;
        visualBuilderContainer: HTMLDivElement | null;
        focusedToolbar: HTMLDivElement | null;
        resizeObserver: ResizeObserver;
    };

    beforeEach(() => {
        elements = {
            overlayWrapper: document.createElement("div"),
            visualBuilderContainer: document.createElement("div"),
            focusedToolbar: document.createElement("div"),
            resizeObserver: new ResizeObserver(() => {}),
        };

        vi.clearAllMocks();
    });

    it("should clean individual field residuals correctly", () => {
        const previousSelectedEditableDOM = document.createElement("div");
        VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM =
            previousSelectedEditableDOM;

        cleanIndividualFieldResidual(elements);

        expect(removeAddInstanceButtons).toHaveBeenCalled();
        expect(
            previousSelectedEditableDOM.getAttribute("contenteditable")
        ).toBeNull();
        expect(elements.resizeObserver.unobserve).toHaveBeenCalledWith(
            previousSelectedEditableDOM
        );
    });

    it("should clean pseudo editable element correctly", () => {
        const pseudoEditableElement = document.createElement("div");
        pseudoEditableElement.classList.add(
            "visual-builder__pseudo-editable-element"
        );
        elements.visualBuilderContainer?.appendChild(pseudoEditableElement);

        cleanIndividualFieldResidual(elements);

        expect(elements.resizeObserver.unobserve).toHaveBeenCalledWith(
            pseudoEditableElement
        );
        expect(pseudoEditableElement.parentNode).toBeNull();
    });
    it("should clean focused toolbar correctly", () => {
        cleanIndividualFieldResidual(elements);

        expect(elements.focusedToolbar?.innerHTML).toBe("");

        const toolbarEvents = [
            VisualBuilderPostMessageEvents.DELETE_INSTANCE,
            VisualBuilderPostMessageEvents.UPDATE_DISCUSSION_ID,
        ];
        toolbarEvents.forEach((event) => {
            //@ts-expect-error - We are accessing private method here, but it is necessary to clean up the event listeners.
            if (visualBuilderPostMessage?.requestMessageHandlers?.has(event)) {
                //@ts-expect-error - We are accessing private method here, but it is necessary to clean up the event listeners.
                expect(
                    visualBuilderPostMessage?.unregisterEvent
                ).toHaveBeenCalledWith(event);
            }
        });
    });
});
