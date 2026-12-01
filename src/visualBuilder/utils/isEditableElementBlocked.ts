import { VisualBuilder } from "..";
import { extractDetailsFromCslp, isValidCslp } from "../../cslp";
import { isFieldBlockedByAutoDraft } from "./fieldLockIndicator";

/** Pseudo editors have no CSLP; their selected content element owns the scope. */
export const isEditableElementBlocked = (
    element: EventTarget | null
): boolean => {
    const owner =
        element instanceof Element
            ? (element.closest("[data-cslp]") ??
              VisualBuilder.VisualBuilderGlobalState.value
                  .previousSelectedEditableDOM)
            : null;
    const cslp = owner?.getAttribute("data-cslp");
    return (
        isValidCslp(cslp) &&
        isFieldBlockedByAutoDraft(extractDetailsFromCslp(cslp))
    );
};
