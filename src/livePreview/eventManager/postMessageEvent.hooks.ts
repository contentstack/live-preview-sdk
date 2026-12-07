import {
    inIframe,
    inVisualEditor,
    isOpeningInNewTab,
} from "../../common/inIframe";
import Config, { syncToStackSdk } from "../../configManager/configManager";
import { sendInitWithRetry } from "../../common/sendInitWithRetry";
import { PublicLogger } from "../../logger/logger";
import { handleWebCompare } from "../../timeline/compare/compare";
import { ILivePreviewWindowType } from "../../types/types";
import { addParamsToUrl, isOpeningInTimeline } from "../../utils";
import livePreviewPostMessage from "./livePreviewEventManager";
import { LIVE_PREVIEW_POST_MESSAGE_EVENTS } from "./livePreviewEventManager.constant";
import {
    HistoryLivePreviewPostMessageEventData,
    LivePreviewInitEventResponse,
    OnChangeLivePreviewPostMessageEventData,
    OnChangeLivePreviewPostMessageEventTypes,
} from "./types/livePreviewPostMessageEvent.type";

/**
 * Registers a post message event listener for history-related events.
 * The listener handles events for forward, backward, and reload actions on the browser history.
 */
export function useHistoryPostMessageEvent(): void {
    livePreviewPostMessage?.on<HistoryLivePreviewPostMessageEventData>(
        LIVE_PREVIEW_POST_MESSAGE_EVENTS.HISTORY,
        (event) => {
            switch (event.data.type) {
                case "forward": {
                    window.history.forward();
                    break;
                }
                case "backward": {
                    window.history.back();
                    break;
                }
                case "reload": {
                    window.history.go();
                    break;
                }
                default: {
                    const exhaustiveCheck: never = event.data.type;
                    throw new Error(`Unhandled event: ${exhaustiveCheck}`);
                }
            }
        }
    );
}

function isHttpUrl(value: string): boolean {
    try {
        const { protocol } = new URL(value, window.location.href);
        return protocol === "http:" || protocol === "https:";
    } catch {
        return false;
    }
}

/**
 * Registers a post message event listener for updating the entry in the live preview.
 */
export function useOnEntryUpdatePostMessageEvent(): void {
    livePreviewPostMessage?.on<OnChangeLivePreviewPostMessageEventData>(
        LIVE_PREVIEW_POST_MESSAGE_EVENTS.ON_CHANGE,
        (event) => {
            try {
                const { ssr, onChange, stackDetails } = Config.get();
                const event_type = event.data._metadata?.event_type;
                // hash is typed as required string, guard is a safety net
                if (event.data.hash) {
                    Config.set("hash", event.data.hash);
                    syncToStackSdk({ hash: event.data.hash });
                }

                // This section will run when there is a change in the entry and the website is CSR
                if (!ssr && !event_type) {
                    onChange();
                }

                if (isOpeningInNewTab()) {
                    if (!window) {
                        PublicLogger.error("window is not defined");
                        return;
                    };

                    if (ssr && !event_type) {
                        const url = new URL(window.location.href);
                        let live_preview = url.searchParams.get("live_preview");
                        let content_type_uid = url.searchParams.get("content_type_uid");
                        let entry_uid = url.searchParams.get("entry_uid");

                        if (live_preview && content_type_uid && entry_uid) {
                            // All required params are present, just reload
                            window.location.reload();
                        } else {
                            live_preview = event.data.hash;
                            content_type_uid = event.data.content_type_uid || stackDetails.contentTypeUid?.toString() || "";
                            entry_uid = event.data.entry_uid || stackDetails.entryUid?.toString() || "";
                            // Set missing params and redirect
                            url.searchParams.set("live_preview", live_preview);
                            if (content_type_uid) {
                                url.searchParams.set(
                                    "content_type_uid",
                                    content_type_uid
                                );
                            }
                            if (entry_uid) {
                                url.searchParams.set(
                                    "entry_uid",
                                    entry_uid
                                );
                            }
                            window.location.href = url.toString();
                        }
                    }

                    // This section will run when the hash changes and the website is SSR or CSR
                    if (event_type === OnChangeLivePreviewPostMessageEventTypes.HASH_CHANGE) {
                        const newUrl = new URL(window.location.href);
                        newUrl.searchParams.set("live_preview", event.data.hash);
                        window.history.pushState({}, "", newUrl.toString());
                    }

                    // This section will run when the URL of the page changes
                    if (event_type === OnChangeLivePreviewPostMessageEventTypes.URL_CHANGE && event.data.url && isHttpUrl(event.data.url)) {
                        window.location.href = event.data.url;
                    }
                }
            } catch (error) {
                PublicLogger.error("Error handling live preview update:", error);
                return;
            }
        }
    );
}

export function sendInitializeLivePreviewPostMessageEvent(): void {
    const config = Config.get();
    const initConfig: {
        shouldReload: boolean;
        href: string;
        sdkVersion: string | undefined;
        mode: number;
        enableLivePreviewOutsideIframe?: boolean;
    } = {
        shouldReload: config.ssr,
        href: window.location.href,
        sdkVersion: process?.env?.PACKAGE_VERSION,
        mode: config.mode,
    };

    if (config.enableLivePreviewOutsideIframe !== undefined) {
        initConfig.enableLivePreviewOutsideIframe = config.enableLivePreviewOutsideIframe;
    }

    if (inIframe() && isOpeningInTimeline()) {
        handleWebCompare();
    }

    if (!livePreviewPostMessage) {
        return;
    }

    const eventManager = livePreviewPostMessage;
    sendInitWithRetry(() =>
        eventManager.send<LivePreviewInitEventResponse>(
            LIVE_PREVIEW_POST_MESSAGE_EVENTS.INIT,
            {
                config: initConfig,
            }
        )
    )
        .then((data) => {
            const {
                contentTypeUid,
                entryUid,
                windowType = ILivePreviewWindowType.PREVIEW,
            } = data || {};

            if(inVisualEditor()){
                return;
            }

            // TODO: the upper condition will the handle the visual editor init double firing issue so later we can remove this once verified
            if (Config?.get()?.windowType && Config.get().windowType === ILivePreviewWindowType.BUILDER) {
                return;
            }

            if (contentTypeUid && entryUid) {
                // Sync is explicit here intentionally: auto-effects via deepsignal would go blind when Config.reset() is called.
                Config.set("stackDetails.contentTypeUid", contentTypeUid);
                Config.set("stackDetails.entryUid", entryUid);
                syncToStackSdk({ contentTypeUid, entryUid });
            } else {
                // TODO: add debug logs that runs conditionally
                // PublicLogger.debug(
                //     "init message did not contain contentTypeUid or entryUid."
                // );
            }
            if (
                Config.get().ssr ||
                isOpeningInTimeline() ||
                isOpeningInNewTab()
            ) {
                addParamsToUrl();
            }
            Config.set("windowType", windowType);

            // set timeout for client side (use to show warning: You are not editing this page)
            if (!Config.get().ssr) {
                setInterval(() => {
                    sendCurrentPageUrlPostMessageEvent();
                }, 1500);
            }

            useHistoryPostMessageEvent();
            useOnEntryUpdatePostMessageEvent();
        })
        .catch((e) => {
            // TODO: add debug logs that runs conditionally
            // PublicLogger.debug("Error while sending init message", e);
        });
}

function sendCurrentPageUrlPostMessageEvent(): void {
    livePreviewPostMessage
        ?.send(LIVE_PREVIEW_POST_MESSAGE_EVENTS.CHECK_ENTRY_PAGE, {
            href: window.location.href,
        })
        .catch(() => {
            // TODO: add debug logs that runs conditionally
        });
}
