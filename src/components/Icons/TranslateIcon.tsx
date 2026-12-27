import { type JSX, Show } from "solid-js";

export type TranslateIconProps = {
  loading?: boolean;
};

const BUBBLE_PATH =
  "M12 2C6.2 2 2 5.8 2 11c0 2.7 1.1 5 3 6.6V21.4c0 .6.6.9 1.1.6l3.6-2.2c.7.1 1.5.2 2.3.2 5.8 0 10-3.8 10-9S17.8 2 12 2Z";

export function TranslateIcon(props: TranslateIconProps): JSX.Element {
  return (
    <svg
      class="vot-logo"
      aria-hidden="true"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
    >
      <path class="vot-logo__bubble" d={BUBBLE_PATH} />
      <Show
        when={props.loading}
        fallback={
          <path
            class="vot-logo__letter"
            d="M9.6 4.9c1 1.3 3.8 1.3 4.8 0M8.3 8.3l3.8 5.4M15.7 8.3l-3.6 5.9c-.8 1.4-1.7 2-3.3 1.8"
          />
        }
      >
        <circle class="vot-logo__dot" cx="7.5" cy="11" r="1.5" />
        <circle class="vot-logo__dot" cx="12" cy="11" r="1.5" />
        <circle class="vot-logo__dot" cx="16.5" cy="11" r="1.5" />
      </Show>
    </svg>
  );
}
