/**
 * Distance from the bottom of the screen to the bottom of the floating tab bar:
 * just above the home indicator on phones that have one (like Facebook's tab
 * bar), otherwise a small gap.
 * @param {number} insetBottom safe-area bottom inset
 * @param {{ navBottom: number; navInsetTuck: number }} layout theme layout tokens
 */
export function navBottomOffset(insetBottom, layout) {
  return insetBottom > 0 ? Math.max(insetBottom - layout.navInsetTuck, layout.navBottom) : layout.navBottom;
}
