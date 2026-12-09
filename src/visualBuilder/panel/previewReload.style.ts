import { css, keyframes } from "goober";

const shake = keyframes`
    0%, 100% { transform: translateX(0); }
    20% { transform: translateX(-4px); }
    40% { transform: translateX(4px); }
    60% { transform: translateX(-3px); }
    80% { transform: translateX(2px); }
`;

const countdown = keyframes`
    from { transform: scaleX(1); }
    to { transform: scaleX(0); }
`;

export function previewReloadStyles() {
    return {
        "visual-builder__preview-reload": css`
            position: fixed;
            z-index: 2147483646;
            box-sizing: border-box;
            height: 40px;
            margin: 0;
            padding: 0 1rem;
            display: inline-flex;
            align-items: center;
            overflow: hidden;
            border: 1px solid transparent;
            border-radius: 4px;
            background: #6c5ce7;
            color: #fff;
            font-family: Inter, sans-serif;
            font-size: 0.875rem;
            font-weight: 600;
            line-height: 1;
            letter-spacing: 0.01rem;
            white-space: nowrap;
            cursor: pointer;
            box-shadow:
                0px 4px 15px 0px rgba(108, 92, 231, 0.2),
                0px 3px 14px 3px rgba(0, 0, 0, 0.12),
                0px 8px 10px 1px rgba(0, 0, 0, 0.14);
            transition: background-color 0.15s ease-in-out;
            & > span {
                display: inline-flex;
                align-items: center;
                gap: 0.5rem;
            }
            svg {
                flex: none;
                display: block;
            }
            &:hover {
                background: #5d50be;
            }
            &:focus-visible {
                outline: 2px solid #ada4f4;
                outline-offset: 2px;
            }
            &.visual-builder__preview-reload--shake {
                animation: ${shake} 0.5s ease-in-out;
            }
            .visual-builder__preview-reload-progress {
                position: absolute;
                left: 0;
                bottom: 0;
                width: 100%;
                height: 3px;
                background: rgba(255, 255, 255, 0.7);
                transform-origin: left;
                display: none;
            }
            &.visual-builder__preview-reload--held
                .visual-builder__preview-reload-progress {
                display: block;
            }
            &.visual-builder__preview-reload--counting
                .visual-builder__preview-reload-progress {
                display: block;
                animation: ${countdown} var(--cs-preview-reload-seconds, 5s)
                    linear forwards;
            }
            @media (prefers-reduced-motion: reduce) {
                &.visual-builder__preview-reload--shake {
                    animation: none;
                }
            }
        `,
        "visual-builder__preview-reload-anchor": css`
            position: fixed;
            z-index: 2147483647;
        `,
        "visual-builder__preview-reload-settings": css`
            box-sizing: border-box;
            width: 320px;
            margin: 0;
            padding: 16px;
            background: #fff;
            border-radius: 8px;
            font-family:
                Inter,
                -apple-system,
                BlinkMacSystemFont,
                "Segoe UI",
                sans-serif;
            font-size: 14px;
            line-height: 1.4;
            color: #222222;
            box-shadow:
                0px 8px 24px rgba(34, 34, 34, 0.16),
                0px 2px 6px rgba(34, 34, 34, 0.12);
            display: flex;
            flex-direction: column;
            gap: 8px;
        `,
        "visual-builder__preview-reload-heading": css`
            margin: 0 0 4px;
            font-weight: 600;
            font-size: 15px;
        `,
        "visual-builder__preview-reload-option": css`
            display: flex;
            gap: 8px;
            align-items: flex-start;
            padding: 8px;
            border-radius: 6px;
            cursor: pointer;
            &:hover {
                background: #f7f9fc;
            }
            input {
                margin: 3px 0 0;
                accent-color: #6c5ce7;
            }
            strong {
                display: block;
                font-weight: 600;
            }
            span span {
                color: #475161;
                font-size: 13px;
            }
        `,
        "visual-builder__preview-reload-seconds": css`
            padding: 0 8px 4px 32px;
            & > div {
                display: flex;
                align-items: center;
                gap: 6px;
            }
            button {
                width: 32px;
                height: 32px;
                border: 1px solid #dde3ee;
                border-radius: 4px;
                background: #fff;
                color: #475161;
                font-size: 16px;
                cursor: pointer;
            }
            button:disabled {
                cursor: not-allowed;
                opacity: 0.4;
            }
            input {
                width: 56px;
                height: 32px;
                box-sizing: border-box;
                border: 1px solid #dde3ee;
                border-radius: 4px;
                text-align: center;
                font-size: 14px;
                -moz-appearance: textfield;
            }
            input::-webkit-outer-spin-button,
            input::-webkit-inner-spin-button {
                -webkit-appearance: none;
                margin: 0;
            }
            input[aria-invalid="true"] {
                border-color: #eb5646;
            }
            small {
                display: block;
                margin-top: 4px;
                font-size: 12px;
                color: #647696;
            }
            small[role="alert"] {
                color: #eb5646;
            }
        `,
        "visual-builder__preview-reload-actions": css`
            display: flex;
            justify-content: flex-end;
            gap: 8px;
            margin-top: 4px;
            button {
                height: 32px;
                padding: 0 16px;
                border-radius: 4px;
                font-size: 14px;
                font-weight: 600;
                cursor: pointer;
                border: 1px solid #6c5ce7;
                background: #fff;
                color: #6c5ce7;
            }
            button[type="submit"] {
                background: #6c5ce7;
                color: #fff;
            }
            button:disabled {
                cursor: not-allowed;
                opacity: 0.5;
            }
        `,
    };
}
