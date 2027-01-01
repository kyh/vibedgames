const glyphs = {
  bolt: '<path d="M18 1 3 19h10l-2 12 18-20H18l4-10z"/>',
  crown: '<path d="m1 7 8 6 7-10 7 10 8-6-4 16H5zm4 18h22v4H5z"/>',
  keyboard:
    '<g fill="none" stroke="currentColor" stroke-width="2.6"><rect x="1.5" y="6" width="29" height="20" rx="3"/><path d="M5 12h3m3 0h3m3 0h3m3 0h3M5 16h3m3 0h3m3 0h3m3 0h3M9 21h14"/></g>',
  back: '<path d="M16 3 2 16l14 13v-8h14V11H16z"/>',
  check: '<path stroke="currentColor" stroke-width="5" fill="none" d="m3 16 9 9L29 6"/>',
  close: '<path stroke="currentColor" stroke-width="4" d="m5 5 22 22M5 27 27 5"/>',
  copy: '<path stroke="currentColor" stroke-width="3" fill="none" d="M10 10h17v18H10z M4 22V4h17"/>',
  expand: '<path d="M2 2h11v4H6v7H2zm17 0h11v11h-4V6h-7zm7 17h4v11H19v-4h7zM2 19h4v7h7v4H2z"/>',
  gamepad:
    '<path fill-rule="evenodd" d="M9 6h14c5 0 8 13 8 17 0 6-6 5-10-1H11c-4 6-10 7-10 1C1 19 4 6 9 6zm0 5v3H6v3h3v3h3v-3h3v-3h-3v-3zm11 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4zm4-4a2 2 0 1 0 0 4 2 2 0 1 0 0-4z"/>',
  local:
    '<circle cx="11" cy="10" r="6"/><path d="M0 27v-2q0-7 11-7t11 7v2zM18 6a6 6 0 1 1 0 9q3-5 0-9m3 12q11 0 11 7v2h-7v-2q0-4-4-7"/>',
  muted:
    '<path d="M2 11h6l8-7v24l-8-7H2z"/><path stroke="currentColor" fill="none" stroke-width="3" d="m20 11 10 10m0-10L20 21"/>',
  online:
    '<g fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="16" cy="16" r="13"/><ellipse cx="16" cy="16" rx="6" ry="13"/><path d="M3 16h26M6 8q10 5 20 0M6 24q10-5 20 0"/></g>',
  pause: '<path d="M6 4h7v24H6zm13 0h7v24h-7z"/>',
  right: '<path d="m5 5 9 11-9 11h7l9-11-9-11zm11 0 9 11-9 11h6l9-11-9-11z"/>',
  shrink: '<path d="M2 9h7V2h4v11H2zm17-7h4v7h7v4H19zm0 17h11v4h-7v7h-4zM2 19h11v11H9v-7H2z"/>',
  solo: '<path d="M3 3l6 1 12 12-4 4L4 9zm26 0-1 6-8 8-4-4 8-8zm-18 13 4 4-4 4-4-4zm-6 6 4 4-4 4-4-4zm17 4 4-4 4 4-4 4z"/><path stroke="currentColor" stroke-width="3" d="m25 15-10 10M6 15l10 10"/>',
  sound:
    '<path d="M2 11h6l8-7v24l-8-7H2z"/><path stroke="currentColor" fill="none" stroke-width="3" d="M20 10q6 6 0 12m4-16q10 10 0 20"/>',
  training:
    '<g stroke="currentColor" fill="none" stroke-width="3.5"><circle cx="16" cy="16" r="11"/><path d="M16 0v8m0 16v8M0 16h8m16 0h8"/></g><circle cx="16" cy="16" r="4"/>',
};

export type Icon = keyof typeof glyphs;

export const icon = (name: Icon) =>
  `<svg aria-hidden="true" fill="currentColor" viewBox="0 0 32 32">${glyphs[name]}</svg>`;

export const iconButton = (action: string, glyph: Icon, label: string) =>
  `<button type="button" class="square" aria-label="${label}" title="${label}" data-action="${action}">${icon(glyph)}</button>`;
