import {
    isFieldBlockedByAutoDraft,
    getPeerLockForContainer,
} from "./fieldLockIndicator";
import visualBuilderPostMessage from "./visualBuilderPostMessage";
import { VisualBuilderPostMessageEvents } from "./../utils/types/postMessage.types";
import { CslpData } from "../../cslp/types/cslp.types";

export function handleDeleteInstance(fieldMetadata: CslpData): void {
    if (
        isFieldBlockedByAutoDraft(fieldMetadata) ||
        getPeerLockForContainer(fieldMetadata)
    )
        return;
    visualBuilderPostMessage
        ?.send(VisualBuilderPostMessageEvents.DELETE_INSTANCE, {
            data:
                fieldMetadata.fieldPathWithIndex +
                "." +
                fieldMetadata.multipleFieldMetadata.index,
            fieldMetadata: fieldMetadata,
        })
        .finally(closeOverlay);
}

export function handleMoveInstance(
    fieldMetadata: CslpData,
    direction: "previous" | "next"
): void {
    if (
        isFieldBlockedByAutoDraft(fieldMetadata) ||
        getPeerLockForContainer(fieldMetadata)
    )
        return;
    visualBuilderPostMessage
        ?.send(VisualBuilderPostMessageEvents.MOVE_INSTANCE, {
            data:
                fieldMetadata.fieldPathWithIndex +
                "." +
                fieldMetadata.multipleFieldMetadata.index,
            direction: direction,
            fieldMetadata: fieldMetadata,
        })
        .finally(closeOverlay);
}

function closeOverlay(): void {
    document
        .querySelector<HTMLDivElement>(".visual-builder__overlay--top")
        ?.click();
}
