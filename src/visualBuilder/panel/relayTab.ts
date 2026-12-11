import Config from "../../configManager/configManager";

let adopted: Window | null = null;

export const relayTab = (): Window | null =>
    (window.opener as Window | null) ?? adopted;

export const adoptRelayTab = (tab: Window | null): void => {
    adopted = tab;
};

export function waitForRelayTab(
    onHere: (previewUrl?: string) => void
): () => void {
    const appOrigin = new URL(Config.get().clientUrlParams.url).origin;
    const onMessage = ({ data, origin, source }: MessageEvent) => {
        if (
            origin !== appOrigin ||
            !source ||
            data?.source !== "cs-builder-relay" ||
            data.type !== "here"
        )
            return;
        adoptRelayTab(source as Window);
        onHere(
            typeof data.previewUrl === "string" ? data.previewUrl : undefined
        );
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
}

const previewHash = (href: string) =>
    href.match(/[?&]live_preview=([^&#]*)/)?.[1] ?? "";

export function previewUrlToLoad(previewUrl?: string): string | null {
    if (!previewUrl) return null;
    let url: URL;
    try {
        url = new URL(previewUrl);
    } catch {
        return null;
    }
    if (url.origin !== window.location.origin) return null;
    const hash = previewHash(url.href);
    if (!hash || hash === previewHash(window.location.href)) return null;
    return url.href;
}
