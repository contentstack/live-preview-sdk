import { expect } from "vitest";

export const NOT_PINNED_REJECTION =
    "contentstack-adv-post-message: The target window is not pinned yet";

export async function expectNoUnhandledRejection(
    run: () => void | Promise<void>
): Promise<void> {
    const unhandled: unknown[] = [];
    const listener = (reason: unknown) => {
        unhandled.push(reason);
    };
    process.on("unhandledRejection", listener);
    try {
        await run();
        await new Promise((resolve) => setTimeout(resolve, 0));
        await new Promise((resolve) => setTimeout(resolve, 0));
    } finally {
        process.off("unhandledRejection", listener);
    }
    expect(unhandled).toEqual([]);
}

export function rejectSendWithNotPinned(
    manager: { send: (...args: any[]) => any },
    onlyFor?: string
): { restore: () => void; rejected: string[] } {
    const original = manager.send;
    const rejected: string[] = [];
    manager.send = ((type: string, ...rest: unknown[]) => {
        if (onlyFor === undefined || type === onlyFor) {
            rejected.push(type);
            return Promise.reject(NOT_PINNED_REJECTION);
        }
        return original.call(manager, type, ...rest);
    }) as typeof manager.send;
    return {
        restore: () => {
            manager.send = original;
        },
        rejected,
    };
}
