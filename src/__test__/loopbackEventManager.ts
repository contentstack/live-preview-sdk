import { vi } from "vitest";

export async function loopbackEventManagerModule() {
    const actual = await vi.importActual<
        typeof import("@contentstack/advanced-post-message")
    >("@contentstack/advanced-post-message");

    class LoopbackEventManager extends actual.EventManager {
        constructor(
            channelId: string,
            options: Partial<
                ConstructorParameters<typeof actual.EventManager>[1]
            > = {}
        ) {
            const { pin: _pin, ...optionsWithoutPin } = options ?? {};
            super(channelId, optionsWithoutPin);
        }
    }

    return { ...actual, EventManager: LoopbackEventManager };
}
