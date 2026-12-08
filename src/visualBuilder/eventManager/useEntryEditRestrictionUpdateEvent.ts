import { VisualBuilder } from "..";
import { extractDetailsFromCslp, isValidCslp } from "../../cslp/cslpdata";
import type { CslpData } from "../../cslp/types/cslp.types";
import { hideOverlay } from "../generators/generateOverlay";
import EventListenerHandlerParams from "../listeners/types";
import { getEntryEditRestrictionForField } from "../utils/fieldLockIndicator";
import visualBuilderPostMessage from "../utils/visualBuilderPostMessage";
import { VisualBuilderPostMessageEvents } from "../utils/types/postMessage.types";
import {
    setEntryEditRestriction,
    toEntryEditRestriction,
} from "../utils/fieldLockStore";

interface EntryEditRestrictionUpdateEvent {
    data: {
        entryUid: string;
        locale: string;
        variantUid?: string;
        restriction: unknown;
    };
}

type FocusOverlayParams = Pick<
    EventListenerHandlerParams,
    | "visualBuilderContainer"
    | "overlayWrapper"
    | "focusedToolbar"
    | "resizeObserver"
>;

/**
 * Mirrors the parent's per-entry edit restriction (older version open, edit disabled, ...) so the
 * entry's fields render disabled with the matching reason. Null clears the scope.
 */
export function useEntryEditRestrictionUpdateEvent(
    focusOverlay: FocusOverlayParams
): void {
    visualBuilderPostMessage?.on(
        VisualBuilderPostMessageEvents.ENTRY_EDIT_RESTRICTION_UPDATE,
        (event: EntryEditRestrictionUpdateEvent) => {
            const { entryUid, locale, variantUid, restriction } = event.data;
            const focusedField = getFocusedFieldMetadata();
            const wasRestricted =
                focusedField && getEntryEditRestrictionForField(focusedField);
            setEntryEditRestriction(
                { entryUid, locale, ...(variantUid ? { variantUid } : {}) },
                toEntryEditRestriction(restriction)
            );
            // A field checks its entry's restriction only when it gains focus, so the field being
            // edited when one lands would stay editable. End that edit and put back the value it
            // had on focus; nothing typed since is sent to the parent. A field that was already
            // restricted when focused shows its reason, so it stays as it is.
            if (
                focusedField &&
                !wasRestricted &&
                getEntryEditRestrictionForField(focusedField)
            ) {
                hideOverlay({
                    visualBuilderContainer: focusOverlay.visualBuilderContainer,
                    visualBuilderOverlayWrapper: focusOverlay.overlayWrapper,
                    focusedToolbar: focusOverlay.focusedToolbar,
                    resizeObserver: focusOverlay.resizeObserver,
                    noTrigger: true,
                });
            }
        }
    );
}

function getFocusedFieldMetadata(): CslpData | null {
    const cslp =
        VisualBuilder.VisualBuilderGlobalState.value.previousSelectedEditableDOM?.getAttribute(
            "data-cslp"
        );
    return isValidCslp(cslp) ? extractDetailsFromCslp(cslp) : null;
}
