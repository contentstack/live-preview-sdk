import { PublicLogger } from "../logger/logger";

const NO_ACK_REJECTION =
    "contentstack-adv-post-message: The ACK was not received";
const NOT_PINNED_REJECTION =
    "contentstack-adv-post-message: The target window is not pinned yet";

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
