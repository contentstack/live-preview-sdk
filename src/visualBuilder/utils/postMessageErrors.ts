import { isNotPinnedRejection } from "../../common/postMessageRejection";
import { PublicLogger } from "../../logger/logger";
import type { VisualBuilderPostMessageEvents } from "./types/postMessage.types";

// adv-post-message does not export ERROR_CODES from its entry point, so the
// wire value is matched directly.
const NO_REQUEST_LISTENER_FOUND = "NO_REQUEST_LISTENER_FOUND";

export function ignoreMissingListener(
    event: VisualBuilderPostMessageEvents
): (error: unknown) => void {
    return (error: unknown) => {
        if (
            (error as { code?: string })?.code === NO_REQUEST_LISTENER_FOUND ||
            isNotPinnedRejection(error)
        ) {
            return;
        }
        PublicLogger.warn(
            `Failed to send "${event}" to the visual builder`,
            error
        );
    };
}
