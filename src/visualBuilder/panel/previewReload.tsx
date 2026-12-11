import classNames from "classnames";
import React from "preact/compat";
import { h, render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { ReloadIcon } from "../components/icons";
import { previewReloadStyles } from "./previewReload.style";
import { markEditorReload } from "./editorReload";

export type PreviewReloadMode = "auto" | "pause" | "manual";
type Choice = { mode: PreviewReloadMode; seconds?: number };

const STORAGE_KEY = "cs-builder-preview-reload";
const ASK_KEY = "cs-builder-preview-reload-ask";
const MIN_SECONDS = 1;
const MAX_SECONDS = 60;
const STEP_SECONDS = 5;
const DEFAULT_SECONDS = 5;
const EDGE = 30;
const GAP = 8;
const BUTTON_HEIGHT = 40;
const PANEL_HOLD_LIMIT_MS = 120000;
const PANEL_HOLD = "panel:";

const OPTIONS: { mode: PreviewReloadMode; title: string; line: string }[] = [
    { mode: "auto", title: "Auto", line: "Reload after every change." },
    {
        mode: "pause",
        title: "After a pause",
        line: "Reload once you stop editing for this many seconds.",
    },
    {
        mode: "manual",
        title: "Manual",
        line: "Reload only when you click the reload button.",
    },
];

const isWholeSecond = (value: string) =>
    /^\d+$/.test(value) &&
    Number(value) >= MIN_SECONDS &&
    Number(value) <= MAX_SECONDS;

const readChoice = (): Choice | null => {
    try {
        const choice = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
        if (!OPTIONS.some(({ mode }) => mode === choice?.mode)) return null;
        if (choice.mode !== "pause") return { mode: choice.mode };
        return isWholeSecond(String(choice.seconds))
            ? choice
            : { mode: "pause", seconds: DEFAULT_SECONDS };
    } catch {
        return null;
    }
};

const style = (name: keyof ReturnType<typeof previewReloadStyles>) =>
    classNames(name, previewReloadStyles()[name]);

function Settings({
    current,
    onSave,
    onClose,
}: {
    current: Choice | null;
    onSave: (choice: Choice) => void;
    onClose: () => void;
}) {
    const [mode, setMode] = useState<PreviewReloadMode>(
        current?.mode ?? "auto"
    );
    const [seconds, setSeconds] = useState(
        String(current?.seconds ?? DEFAULT_SECONDS)
    );
    const secondsInput = useRef<HTMLInputElement>(null);
    const firstOption = useRef<HTMLInputElement>(null);
    const valid = mode !== "pause" || isWholeSecond(seconds);

    useEffect(() => firstOption.current?.focus(), []);
    useEffect(() => {
        const input = secondsInput.current;
        if (!input) return;
        const keep = (event: WheelEvent) => event.preventDefault();
        input.addEventListener("wheel", keep, { passive: false });
        return () => input.removeEventListener("wheel", keep);
    }, [mode]);

    const step = (direction: 1 | -1) =>
        setSeconds((value) => {
            const steps = (Number(value) || 0) / STEP_SECONDS;
            const next =
                direction > 0
                    ? (Math.floor(steps) + 1) * STEP_SECONDS
                    : (Math.ceil(steps) - 1) * STEP_SECONDS;
            return String(Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, next)));
        });

    return (
        <form
            className={style("visual-builder__preview-reload-settings")}
            role="dialog"
            aria-label="Preview reload"
            onKeyDown={(event) => event.key === "Escape" && onClose()}
            onSubmit={(event) => {
                event.preventDefault();
                if (!valid) return;
                onSave(
                    mode === "pause"
                        ? { mode, seconds: Number(seconds) }
                        : { mode }
                );
            }}
        >
            <p className={style("visual-builder__preview-reload-heading")}>
                How should the preview update?
            </p>
            {OPTIONS.map((option, index) => (
                <div key={option.mode}>
                    <label
                        className={style(
                            "visual-builder__preview-reload-option"
                        )}
                    >
                        <input
                            ref={index === 0 ? firstOption : undefined}
                            type="radio"
                            name="cs-preview-reload"
                            value={option.mode}
                            checked={mode === option.mode}
                            onChange={() => setMode(option.mode)}
                        />
                        <span>
                            <strong>{option.title}</strong>
                            <span>{option.line}</span>
                        </span>
                    </label>
                    {option.mode === "pause" && mode === "pause" && (
                        <div
                            className={style(
                                "visual-builder__preview-reload-seconds"
                            )}
                        >
                            <div>
                                <button
                                    type="button"
                                    aria-label="Fewer seconds"
                                    disabled={
                                        !isWholeSecond(seconds) ||
                                        Number(seconds) <= MIN_SECONDS
                                    }
                                    onClick={() => step(-1)}
                                >
                                    −
                                </button>
                                <input
                                    ref={secondsInput}
                                    type="number"
                                    inputMode="numeric"
                                    min={MIN_SECONDS}
                                    max={MAX_SECONDS}
                                    step={1}
                                    aria-label="Seconds to wait"
                                    aria-invalid={!valid}
                                    value={seconds}
                                    onInput={(event) =>
                                        setSeconds(event.currentTarget.value)
                                    }
                                />
                                <button
                                    type="button"
                                    aria-label="More seconds"
                                    disabled={
                                        !isWholeSecond(seconds) ||
                                        Number(seconds) >= MAX_SECONDS
                                    }
                                    onClick={() => step(1)}
                                >
                                    +
                                </button>
                                <span>seconds</span>
                            </div>
                            <small role={valid ? undefined : "alert"}>
                                {valid
                                    ? `${MIN_SECONDS} to ${MAX_SECONDS} seconds`
                                    : `Enter ${MIN_SECONDS} to ${MAX_SECONDS} seconds.`}
                            </small>
                        </div>
                    )}
                </div>
            ))}
            <div className={style("visual-builder__preview-reload-actions")}>
                <button type="button" onClick={onClose}>
                    Cancel
                </button>
                <button type="submit" disabled={!valid}>
                    Save
                </button>
            </div>
        </form>
    );
}

export function previewReload() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    const editing = new Set<string>();
    let watchedOverlay: Element | null = null;
    let place = { right: EDGE, bottom: EDGE };

    const button = document.createElement("button");
    button.type = "button";
    button.className = style("visual-builder__preview-reload");
    button.setAttribute("aria-label", "Reload preview");
    button.title = "Reload preview";
    render(
        h("span", {}, [
            h(ReloadIcon, {}),
            "Reload preview",
            h("span", {
                class: "visual-builder__preview-reload-progress",
                "aria-hidden": "true",
            }),
        ]),
        button
    );
    button.addEventListener("animationend", () =>
        button.classList.remove("visual-builder__preview-reload--shake")
    );
    const dialog = document.createElement("div");
    dialog.className = style("visual-builder__preview-reload-anchor");

    const reload = () => {
        clearTimeout(timer);
        pending = false;
        if (!readChoice()) sessionStorage.setItem(ASK_KEY, "set");
        markEditorReload();
        window.history.go();
    };
    button.addEventListener("click", reload);

    const position = () => {
        for (const el of [button, dialog]) {
            el.style.right = `${place.right}px`;
        }
        button.style.bottom = `${place.bottom}px`;
        dialog.style.bottom = `${place.bottom + BUTTON_HEIGHT + GAP}px`;
    };

    const closeSettings = () => {
        render(null, dialog);
        dialog.remove();
    };
    const openSettings = () => {
        document.body.append(dialog);
        render(
            h(Settings, {
                current: readChoice(),
                onClose: closeSettings,
                onSave: (choice) => {
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
                    closeSettings();
                },
            }),
            dialog
        );
        position();
    };

    const showButton = () => {
        if (!button.isConnected) {
            document.body.append(button);
            button.classList.add("visual-builder__preview-reload--shake");
        }
        position();
    };

    const countDown = () => {
        clearTimeout(timer);
        const choice = readChoice();
        button.classList.remove(
            "visual-builder__preview-reload--counting",
            "visual-builder__preview-reload--held"
        );
        if (!pending) return;
        if (choice?.mode === "auto") {
            if (!editing.size) reload();
            return;
        }
        if (choice?.mode !== "pause") return;
        if (editing.size) {
            button.classList.add("visual-builder__preview-reload--held");
            return;
        }
        const seconds = choice.seconds ?? DEFAULT_SECONDS;
        timer = setTimeout(reload, seconds * 1000);
        button.style.setProperty("--cs-preview-reload-seconds", `${seconds}s`);
        void button.offsetWidth;
        button.classList.add("visual-builder__preview-reload--counting");
    };

    function setEditing(reason: string, on: boolean) {
        if (editing.has(reason) === on) return;
        if (on) editing.add(reason);
        else editing.delete(reason);
        countDown();
    }

    const overlayWatcher = new MutationObserver(() =>
        setEditing("page", !!watchedOverlay?.classList.contains("visible"))
    );
    const watchPageEditing = () => {
        if (watchedOverlay?.isConnected) return;
        overlayWatcher.disconnect();
        watchedOverlay = document.querySelector(
            ".visual-builder__overlay__wrapper"
        );
        if (!watchedOverlay) return;
        overlayWatcher.observe(watchedOverlay, {
            attributes: true,
            attributeFilter: ["class"],
        });
        editing.delete("page");
        if (watchedOverlay.classList.contains("visible")) editing.add("page");
    };

    const holdLimits = new Map<string, ReturnType<typeof setTimeout>>();
    const holdForPanel = (id: string, active: boolean) => {
        const reason = PANEL_HOLD + id;
        clearTimeout(holdLimits.get(reason));
        holdLimits.delete(reason);
        if (active)
            holdLimits.set(
                reason,
                setTimeout(() => holdForPanel(id, false), PANEL_HOLD_LIMIT_MS)
            );
        setEditing(reason, active);
    };
    const endPanelHolds = () => {
        for (const reason of [...editing])
            if (reason.startsWith(PANEL_HOLD))
                holdForPanel(reason.slice(PANEL_HOLD.length), false);
    };

    document.addEventListener("visibilitychange", () =>
        setEditing("away", document.hidden)
    );

    if (sessionStorage.getItem(ASK_KEY)) {
        sessionStorage.removeItem(ASK_KEY);
        openSettings();
    }

    return {
        mode: (): PreviewReloadMode | undefined => readChoice()?.mode,
        onStale() {
            const choice = readChoice();
            if (choice?.mode !== "auto") showButton();
            if (choice?.mode !== "pause" && choice?.mode !== "auto") return;
            pending = true;
            watchPageEditing();
            countDown();
        },
        held: () => editing.size > 0,
        setEditing,
        holdForPanel,
        endPanelHolds,
        openSettings,
        owns: (target: Node) =>
            button.contains(target) || dialog.contains(target),
        placeAt(right: number, aboveFormButton: boolean) {
            place = {
                right: right + EDGE,
                bottom: EDGE + (aboveFormButton ? BUTTON_HEIGHT + GAP : 0),
            };
            position();
        },
    };
}
