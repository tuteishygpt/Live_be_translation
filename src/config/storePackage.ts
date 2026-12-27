/** The Chrome Web Store package has no voices of the Edge browser. */
export const HAS_ONLY_STANDARD_VOICES =
  typeof IS_STORE_PACKAGE !== "undefined" && IS_STORE_PACKAGE;
