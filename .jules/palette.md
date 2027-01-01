## 2026-08-04 - Keyboard Accessible File Dropzones
**Learning:** When native file inputs are hidden, their visible wrappers must be made accessible by adding tabindex, role='button', aria-label, and keyboard event handlers.
**Action:** Always add keyboard event handlers and ARIA attributes to custom file dropzone wrappers.
## 2024-03-24 - Accessibility Improvements for Image Dropzone
**Learning:** Found that custom file dropzones implemented by hiding the native `<input type="file">` (using `class="hidden"`) lose all keyboard accessibility. They cannot be focused with Tab, and Enter/Space keys do not trigger the file dialog for screen reader and keyboard-only users.
**Action:** Always ensure the custom dropzone wrapper is focusable (`tabindex="0"`), has an appropriate ARIA role (`role="button"`), an `aria-label`, and explicit keyboard event listeners (`@keydown.enter.prevent` and `@keydown.space.prevent`) to programmatically trigger the hidden input, along with `:focus-visible` styling for visual feedback.
## 2024-08-02 - Accessible Hidden File Inputs
**Learning:** Native `<input type="file">` elements that are hidden (via `display: none` or Tailwind's `.hidden`) lose all focusability and keyboard interactivity, preventing keyboard-only users from triggering file selection dialogs.
**Action:** When creating custom file dropzones or upload buttons that wrap hidden inputs, always explicitly restore accessibility on the wrapper element by adding `tabindex="0"`, `role="button"`, an appropriate `aria-label`, and explicit keyboard event handlers (like `@keydown.enter.prevent` and `@keydown.space.prevent`) to programmatically click the hidden input.
## 2026-08-01 - Accessible Custom Dropzones
**Learning:** When using visually hidden file inputs (`display: none`) for custom drag-and-drop zones, keyboard accessibility is completely lost, leaving keyboard-only users unable to upload files.
**Action:** Always add `tabindex="0"`, `role="button"`, an `aria-label`, and explicit keyboard event handlers (like enter and space) to the visible dropzone wrapper to programmatically click the hidden input.
## 2026-07-30 - [Keyboard Accessibility for Visually Hidden File Inputs]
**Learning:** When using visually hidden `<input type="file">`, keyboard users (using Tab) cannot naturally focus and activate the input if its wrapper lacks focusability and keyboard event handlers.
**Action:** Add `tabindex="0"`, `role="button"`, an `aria-label`, and explicit keyboard event handlers (like `@keydown.enter.prevent` and `@keydown.space.prevent`) to the visible wrapper element, and ensure it has a `:focus-visible` outline state.
## 2026-07-29 - Make hidden file inputs accessible
**Learning:** Custom file dropzones that hide the actual `<input type="file">` element break keyboard accessibility if the visible wrapper isn't made focusable and interactive.
**Action:** When implementing custom file dropzones, add `tabindex="0"`, `role="button"`, an `aria-label`, and keyboard event handlers (like `@keydown.enter.prevent` and `@keydown.space.prevent`) to the visible wrapper element, and ensure it has a CSS `:focus-visible` state.
## 2026-07-28 - Keyboard Accessible Custom File Inputs
**Learning:** Custom file inputs and dropzones implemented with a hidden `<input type="file">` inside a `<div>` or `<label>` are inaccessible to keyboard navigators, as `display: none` removes the input from the tab order.
**Action:** Always add `tabindex="0"`, `role="button"`, `aria-label`, and keyboard handlers (`@keydown.enter`, `@keydown.space`) to the custom container or label to restore keyboard accessibility.
## 2024-05-24 - Restore keyboard accessibility for custom Alpine.js file dropzones
**Learning:** When implementing custom file dropzones or file inputs in Alpine.js where the actual `<input type="file">` is visually hidden (e.g., using `class="hidden"` or `display: none`), the element loses keyboard focusability and interaction, making it inaccessible to keyboard users.
**Action:** Restore keyboard accessibility by adding `tabindex="0"`, `role="button"`, an `aria-label`, and keyboard event handlers (like `@keydown.enter.prevent` and `@keydown.space.prevent`) to the visible wrapper element so it programmatically clicks the hidden input, and ensure the wrapper has a CSS `:focus-visible` state.
## 2024-08-07 - Keyboard Accessibility for Hidden File Inputs
**Learning:** When implementing custom file dropzones or file inputs in Alpine.js where the actual <input type="file"> is visually hidden (e.g., using class="hidden"), it completely removes keyboard accessibility for the input.
**Action:** Restore keyboard accessibility by adding tabindex="0", role="button", an aria-label, and keyboard event handlers (@keydown.enter.prevent and @keydown.space.prevent) to the visible wrapper element so it programmatically clicks the hidden input, and ensure the wrapper has a CSS :focus-visible state.
## 2026-08-13 - Dynamic tooltips for disabled states
**Learning:** Buttons using Alpine.js `:disabled` bindings leave users confused because there is no feedback explaining the required condition.
**Action:** Always pair dynamically disabled buttons with a descriptive `:title` attribute that conditionally explains what the user must do to enable it.
## 2024-08-10 - Dynamic Tooltips for Disabled Buttons
**Learning:** Disabled buttons without explanation cause user frustration as users do not know how to enable them, reducing accessibility and clarity.
**Action:** Always pair dynamically disabled buttons (e.g., those using Alpine.js :disabled bindings) with a descriptive tooltip (using the :title attribute) that explains the condition required to enable the button.
## 2024-08-08 - Explain Disabled States
**Learning:** When buttons are dynamically disabled (e.g., via Alpine.js `:disabled` binding) without explanation, users can be confused as to why the action is unavailable.
**Action:** Always pair dynamically disabled buttons with a descriptive tooltip (e.g., using `:title`) explaining the condition required to enable the button.

## 2024-08-22 - Duplicate Alpine.js Bindings Hide Tooltips
**Learning:** When using multiple bindings for the same attribute (like `:title`) on a single element in Alpine.js, the latter binding silently overrides the former. This can unintentionally hide essential accessibility tooltips meant to explain disabled states.
**Action:** Always combine conditional tooltip logic into a single `:title` binding (e.g., `:title="isDisabled ? 'Why disabled' : 'Normal action'"`) instead of defining it twice.

## 2026-12-24 - Hide off-screen panels with `inert`, not `visibility`
**Learning:** Hiding the closed phone sidebar with `visibility: hidden` made its links refuse focus when it opened: `.sidebar-link` has `transition: all`, which also delays the inherited `visibility`, so `focus()` ran while the link still counted as hidden. `inert` switches at once and keeps the slide animation.
**Action:** For panels that slide in and out, bind `:inert` and move focus in `$nextTick`. The sidebar is always docked from 1024px up, so its `inert` must also depend on `sidebarDocked`.

## 2026-12-29 - Keep errors out of the output state
**Learning:** Base64, URL and Hash wrote error text into their `*Output` value. Copy is shown whenever that value is set, so it copied the error and said "Copied to clipboard!".
**Action:** Give each tool a separate error field, shown under the input inside an always-present `role="status"`, and leave its output empty on failure.

## 2026-12-31 - Formatters keep the last valid output on purpose
**Learning:** JSON and XML Formatter leave the previous output on screen while the input has an error, so the pane does not blank out or lose its scroll position on every half-typed edit. But Copy handed over that old version and said "Copied to clipboard!".
**Action:** In live formatters keep the old output, but mark it as the last valid version and refuse Copy until the error is fixed. Emptying the output on error is still right for one-shot converters such as Base64 and URL.

## 2027-01-01 - Clear the saved result before making a new one
**Learning:** QR Code kept its last canvas after Clear or an error, so Download PNG saved a code that was no longer on screen, with nothing to tell the user. Its empty-state hint was an Alpine `<template>` inside `#qr-preview`, which `generate()` empties with `innerHTML`, so the hint never came back.
**Action:** Drop the stored file or canvas first, then build the new one. For debounced previews, refresh before downloading. Keep Alpine markup outside containers that plain JavaScript overwrites.
