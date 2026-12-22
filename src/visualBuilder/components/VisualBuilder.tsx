import classNames from "classnames";
import { hideOverlay } from "../generators/generateOverlay";
import {
    visualBuilderStyles,
    VisualBuilderGlobalStyles,
} from "../visualBuilder.style";
import React from "preact/compat";
import { isOpenInBuilder , isOpenInPreviewShare} from "../../utils";

interface VisualBuilderProps {
    visualBuilderContainer: HTMLDivElement | null;
    resizeObserver: ResizeObserver;
}

function VisualBuilderComponent(props: VisualBuilderProps): JSX.Element | null {
    const isInBuilder = isOpenInBuilder();
    const isInPreviewShare = isOpenInPreviewShare();

    if (!isInBuilder && !isInPreviewShare) {
        return null;
    }

    return (
        <>
            {/* For some reason, goober's glob and createGlobalStyle were not working in this case. */}
            {/* glob also does not work when called in visualBuilder's constructor */}
            <style
                dangerouslySetInnerHTML={{
                    __html: VisualBuilderGlobalStyles,
                }}
            />
            <div
                className={classNames(
                    visualBuilderStyles()["visual-builder__cursor"],
                    "visual-builder__cursor"
                )}
                data-testid="visual-builder__cursor"
            ></div>
            <div
                className={classNames(
                    visualBuilderStyles()["visual-builder__overlay__wrapper"],
                    "visual-builder__overlay__wrapper"
                )}
                data-testid="visual-builder__overlay__wrapper"
                onClick={(event) => {
                    const targetElement = event.currentTarget as HTMLDivElement;

                    const focusedToolbar = document.querySelector(
                        ".visual-builder__focused-toolbar"
                    ) as HTMLDivElement;

                    hideOverlay({
                        visualBuilderContainer: props.visualBuilderContainer,
                        visualBuilderOverlayWrapper: targetElement,
                        focusedToolbar: focusedToolbar,
                        resizeObserver: props.resizeObserver,
                    });
                }}
            >
                <div
                    className={classNames(
                        "visual-builder__overlay visual-builder__overlay--top",
                        visualBuilderStyles()["visual-builder__overlay"]
                    )}
                    data-testid="visual-builder__overlay--top"
                ></div>
                <div
                    data-testid="visual-builder__overlay--left"
                    className={classNames(
                        "visual-builder__overlay visual-builder__overlay--left",
                        visualBuilderStyles()["visual-builder__overlay"]
                    )}
                ></div>
                <div
                    data-testid="visual-builder__overlay--right"
                    className={classNames(
                        "visual-builder__overlay visual-builder__overlay--right",
                        visualBuilderStyles()["visual-builder__overlay"]
                    )}
                ></div>
                <div
                    data-testid="visual-builder__overlay--bottom"
                    className={classNames(
                        "visual-builder__overlay visual-builder__overlay--bottom",
                        visualBuilderStyles()["visual-builder__overlay"]
                    )}
                ></div>
                <div
                    data-testid="visual-builder__overlay--outline"
                    className={classNames(
                        "visual-builder__overlay--outline",
                        visualBuilderStyles()[
                            "visual-builder__overlay--outline"
                        ]
                    )}
                ></div>
            </div>

            <div
                className={classNames(
                    "visual-builder__hover-outline visual-builder__hover-outline--unclickable",
                    visualBuilderStyles()["visual-builder__hover-outline"],
                    visualBuilderStyles()[
                        "visual-builder__hover-outline--unclickable"
                    ],
                    visualBuilderStyles()["visual-builder__hover-outline--hidden"]
                )}
                data-testid="visual-builder__hover-outline"
            ></div>
            <div
                className={classNames(
                    "visual-builder__lock-avatar visual-builder__lock-avatar--hidden",
                    visualBuilderStyles()["visual-builder__lock-avatar"],
                    visualBuilderStyles()["visual-builder__lock-avatar--hidden"]
                )}
                data-testid="visual-builder__lock-avatar"
            ></div>
            <div
                className={classNames(
                    "visual-builder__focused-toolbar",
                    visualBuilderStyles()["visual-builder__focused-toolbar"]
                )}
                data-testid="visual-builder__focused-toolbar"
            ></div>
        </>
    );
}

export default VisualBuilderComponent;
