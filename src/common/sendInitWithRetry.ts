import { isNoAckRejection } from "./postMessageRejection";

const INIT_MAX_RETRIES = 5;
const INIT_RETRY_DELAY_MS = 1000;

export async function sendInitWithRetry<T>(send: () => Promise<T>): Promise<T> {
    for (let retry = 0; ; retry++) {
        try {
            return await send();
        } catch (error) {
            if (!isNoAckRejection(error) || retry >= INIT_MAX_RETRIES) {
                throw error;
            }
            await new Promise((resolve) =>
                setTimeout(resolve, INIT_RETRY_DELAY_MS)
            );
        }
    }
}
