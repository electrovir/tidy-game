import {css, unsafeCSS} from 'element-vir';

/** The shared palette: a dark room backdrop with cardboard-colored buttons. */
export const tidyColors = {
    backdrop: unsafeCSS('#2b211b'),
    text: unsafeCSS('#fff6e8'),
    button: unsafeCSS('#f1dcc0'),
    buttonText: unsafeCSS('#3b2a1e'),
};

/** Rounded, cardboard-like buttons. `primary` marks the main action. */
export const buttonStyles = css`
    button {
        font: inherit;
        font-weight: bold;
        cursor: pointer;
        border: none;
        border-radius: 12px;
        padding: 8px 14px;
        background: ${tidyColors.button};
        color: ${tidyColors.buttonText};
        box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.18);

        &.primary {
            background: #e9a23b;
        }

        &:disabled {
            cursor: default;
            opacity: 0.5;
        }
    }
`;
