import { isEditableElementBlocked } from "./isEditableElementBlocked";
import { throttle } from "lodash-es";
import { VisualBuilder } from "../index";
import {
    isEllipsisActive,
    generatePseudoEditableElement,
} from "../generators/generatePseudoEditableField";
import { VISUAL_BUILDER_FIELD_TYPE_ATTRIBUTE_KEY } from "./constants";
import { getMultilinePlaintext } from "./getMultilinePlaintext";
import {
    cancelPendingFieldSync,
    handleFieldInput, handleFieldKeyDown,
} from "./handleFieldMouseDown";
import { FieldDataType, VisualBuilderEditContext } from "./types/index.types";
import { updateFocussedState } from "./updateFocussedState";
import { pasteAsPlainText } from "./pasteAsPlainText";

import { extractDetailsFromCslp, isValidCslp } from "../../cslp";
import { getHardEntryEditRestrictionForField } from "./fieldLockIndicator";
import { subscribeEntryFieldLockInfo } from "./fieldLockStore";

let cleanupInlineEditing: (() => void) | undefined;

export const cleanInlineEditing = () => {
    cleanupInlineEditing?.();
    cleanupInlineEditing = undefined;
    cancelPendingFieldSync();
    pasteAsPlainText.cancel();
};

export function enableInlineEditing({
    expectedFieldData,
    editableElement,
    fieldType,
    elements,
}: {
    expectedFieldData: any;
    editableElement: HTMLElement;
    fieldType: FieldDataType;
    elements: VisualBuilderEditContext;
}) {
    if (isEditableElementBlocked(editableElement)) return;
    cleanInlineEditing();
    const { visualBuilderContainer, resizeObserver } = elements;
    let cancelInlineLayout: (() => void) | undefined;
    let actualEditableField = editableElement as HTMLElement;

    VisualBuilder.VisualBuilderGlobalState.value.focusFieldValue =
        actualEditableField?.innerText;

    const elementComputedDisplay =
        window.getComputedStyle(actualEditableField).display;

    
    let textContent =
        (editableElement as HTMLElement).innerText ||
        editableElement.textContent ||
        "";

    if (fieldType === FieldDataType.MULTILINE) {
        textContent = getMultilinePlaintext(actualEditableField);
        actualEditableField.addEventListener("paste", pasteAsPlainText);
    }
    const expectedTextContent = expectedFieldData;
    
    const isFieldLastEdited = document.querySelector("[data-cs-last-edited]") === editableElement;
    if (
        (expectedTextContent && textContent !== expectedTextContent) ||
        isEllipsisActive(editableElement as HTMLElement) ||
        isFieldLastEdited
    ) {
        // TODO: Testing will be done in the E2E.
        const pseudoEditableField = generatePseudoEditableElement(
            { editableElement: editableElement as HTMLElement },
            { textContent: expectedFieldData } 
        );

        (editableElement as HTMLElement).style.visibility = "hidden";

        // set field type attribute to the pseudo editable field
        // ensures proper keydown handling similar to the actual editable field
        pseudoEditableField.setAttribute(
            VISUAL_BUILDER_FIELD_TYPE_ATTRIBUTE_KEY,
            fieldType
        );
        visualBuilderContainer.appendChild(pseudoEditableField);
        actualEditableField = pseudoEditableField;

        if (fieldType === FieldDataType.MULTILINE)
            actualEditableField.addEventListener("paste", pasteAsPlainText);

        // we will unobserve this in hideOverlay
        elements.resizeObserver.observe(pseudoEditableField);
    } else if (elementComputedDisplay === "inline") {
        // if the editable field is inline
        const onInlineElementInput = throttle(() => {
            const overlayWrapper = visualBuilderContainer.querySelector(
                ".visual-builder__overlay__wrapper"
            ) as HTMLDivElement;
            const focusedToolbar = visualBuilderContainer.querySelector(
                ".visual-builder__focused-toolbar"
            ) as HTMLDivElement;
            updateFocussedState({
                editableElement: actualEditableField,
                visualBuilderContainer,
                overlayWrapper,
                focusedToolbar,
                resizeObserver,
            });
        }, 200);
        cancelInlineLayout = () => {
            onInlineElementInput.cancel();
            actualEditableField.removeEventListener(
                "input",
                onInlineElementInput
            );
        };
        actualEditableField.addEventListener("input", onInlineElementInput);
    }

    actualEditableField.setAttribute("contenteditable", "true");
    // caret follows the text direction (fixes LTR caret on RTL content)
    actualEditableField.setAttribute("dir", "auto");
    actualEditableField.addEventListener("input", handleFieldInput);
    actualEditableField.addEventListener("keydown", handleFieldKeyDown);

    editableElement.setAttribute("data-cs-last-edited", "true");

    // focus on the contenteditable element to start accepting input
    actualEditableField.focus();

    const cslp = editableElement.getAttribute("data-cslp");
    const fieldMetadata = isValidCslp(cslp)
        ? extractDetailsFromCslp(cslp)
        : null;
    const acceptedValue =
        VisualBuilder.VisualBuilderGlobalState.value.focusFieldValue;
    const unsubscribe = subscribeEntryFieldLockInfo(() => {
        if (
            !fieldMetadata ||
            !getHardEntryEditRestrictionForField(fieldMetadata)
        )
            return;
        cleanInlineEditing();
        for (const element of [editableElement, actualEditableField]) {
            element.removeAttribute(VISUAL_BUILDER_FIELD_TYPE_ATTRIBUTE_KEY);
            element.removeAttribute("contenteditable");
            element.removeAttribute("dir");
            element.removeEventListener("input", handleFieldInput);
            element.removeEventListener("keydown", handleFieldKeyDown);
            element.removeEventListener("paste", pasteAsPlainText);
        }
        if (acceptedValue != null) editableElement.innerText = acceptedValue;
        if (actualEditableField !== editableElement) {
            resizeObserver.unobserve(actualEditableField);
            actualEditableField.remove();
            editableElement.style.removeProperty("visibility");
        }
        VisualBuilder.VisualBuilderGlobalState.value.focusFieldValue = null;
        VisualBuilder.VisualBuilderGlobalState.value.focusFieldReceivedInput =
            false;
    });
    cleanupInlineEditing = () => {
        unsubscribe();
        cancelInlineLayout?.();
    };
}
