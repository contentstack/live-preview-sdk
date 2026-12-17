import {
    ERROR_MESSAGES,
    getErrorMessage,
} from "@contentstack/advanced-post-message";
import { PublicLogger } from "../logger/logger";

const NO_ACK_REJECTION = getErrorMessage(
    ERROR_MESSAGES.sendEvent.noAckReceived
);
const NOT_PINNED_REJECTION = getErrorMessage(
    ERROR_MESSAGES.sendEvent.notPinned
);

export function isNoAckRejection(error: unknown): boolean {
    return error === NO_ACK_REJECTION;
}

export function isNotPinnedRejection(error: unknown): boolean {
    return error === NOT_PINNED_REJECTION;
}

export function isHostNotReadyRejection(error: unknown): boolean {
    return isNoAckRejection(error) || isNotPinnedRejection(error);
}

export function ignoreHostNotReadyRejection(error: unknown): void {
    if (isHostNotReadyRejection(error)) {
        return;
    }
    PublicLogger.warn("Failed to send post message", error);
}
