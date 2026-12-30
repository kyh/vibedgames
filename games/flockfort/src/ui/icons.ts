const SVG = "http://www.w3.org/2000/svg";

const PATHS = {
  acorn:
    '<path d="M6 11h20c0 9-5 15-10 18C11 26 6 20 6 11z" fill="#d98a3d"/><path d="M4 11c0-4 6-7 12-7s12 3 12 7c0 1-1 2-2 2H6c-1 0-2-1-2-2z" fill="#8a5530"/><path d="M16 1v4" stroke="#8a5530" stroke-width="3" stroke-linecap="round"/><path d="M11 16c0 3 1 5 3 7" stroke="#f7c58a" stroke-width="2.5" stroke-linecap="round" fill="none"/>',
  boulder:
    '<path d="M5 20c0-8 5-14 12-14s11 6 11 13-5 9-12 9S5 26 5 20z" fill="#8d9dab"/><path d="M10 17c1-4 4-6 7-6" stroke="#c9d5dd" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M4 4v5M9 2v4M27 3v4" stroke="#43294f" stroke-width="2.5" stroke-linecap="round"/>',
  brace:
    '<path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z" fill="#3aa79b"/><path d="M16 9v13M10 15h12" stroke="#fff0cf" stroke-width="4" stroke-linecap="round"/>',
  cloak:
    '<path d="M16 3c-6 0-9 5-9 10 0 8-2 12-4 16h26c-2-4-4-8-4-16 0-5-3-10-9-10z" fill="#7a5a9c"/><ellipse cx="16" cy="13" rx="5.5" ry="6" fill="#43294f"/><circle cx="14" cy="13" r="1.4" fill="#ffd45e"/><circle cx="18.500" cy="13" r="1.4" fill="#ffd45e"/>',
  fangs:
    '<path d="M4 7c8 4 16 4 24 0-1 5-3 7-5 8l-2 11-5-9h-1l-5 9-2-11C6 14 5 12 4 7z" fill="#fff0cf" stroke="#43294f" stroke-width="1.6" stroke-linejoin="round"/>',
  frenzy:
    '<path d="M7 27C8 18 12 9 19 4M14 28c0-8 4-15 10-19M21 29c0-6 3-10 7-13" stroke="#e5593f" stroke-width="4" stroke-linecap="round" fill="none"/>',
  gallop:
    '<path d="M18 2L7 18h7l-2 12 12-17h-7z" fill="#ffc53a" stroke="#43294f" stroke-width="1.6" stroke-linejoin="round"/>',
  howl: '<path d="M4 20c4-2 6-6 7-11l4 5c5 0 8 3 8 7s-4 7-9 7S5 25 4 20z" fill="#7a5a9c"/><path d="M22 6c3 1 5 3 6 6M21 11c2 .5 3 2 3.500 3.500" stroke="#e5593f" stroke-width="3" stroke-linecap="round" fill="none"/>',
  improve:
    '<path d="M16 4l10 10h-6v13h-8V14H6z" fill="#46a866" stroke="#43294f" stroke-width="1.6" stroke-linejoin="round"/>',
  leap: '<path d="M4 25C7 10 20 6 26 17" stroke="#2f8fd8" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M28 10l-1 10-9-4z" fill="#2f8fd8"/><path d="M12 28h9" stroke="#43294f" stroke-width="3" stroke-linecap="round"/>',
  moon: '<path d="M21 4a12 12 0 1 0 8 17A10 10 0 0 1 21 4z" fill="#b9c8ff"/>',
  paws: '<ellipse cx="16" cy="21" rx="7" ry="6" fill="#7a5a9c"/><circle cx="7" cy="14" r="3" fill="#7a5a9c"/><circle cx="13" cy="8" r="3.200" fill="#7a5a9c"/><circle cx="20" cy="8" r="3.200" fill="#7a5a9c"/><circle cx="26" cy="14" r="3" fill="#7a5a9c"/>',
  pup: '<path d="M6 5l5 5h10l5-5v13c0 6-5 10-10 10S6 24 6 18z" fill="#9a70a6"/><circle cx="12" cy="17" r="2" fill="#43294f"/><circle cx="20" cy="17" r="2" fill="#43294f"/><path d="M14 22h4l-2 2z" fill="#43294f"/>',
  remove:
    '<path d="M8 8l16 16M24 8L8 24" stroke="#e5593f" stroke-width="5" stroke-linecap="round"/>',
  sheep:
    '<circle cx="10" cy="12" r="6" fill="#fffaf0"/><circle cx="22" cy="12" r="6" fill="#fffaf0"/><circle cx="16" cy="9" r="6" fill="#fffaf0"/><circle cx="9" cy="20" r="6" fill="#fffaf0"/><circle cx="23" cy="20" r="6" fill="#fffaf0"/><circle cx="16" cy="24" r="6" fill="#fffaf0"/><ellipse cx="16" cy="17" rx="6" ry="7" fill="#f0cfa4"/><circle cx="13.500" cy="16" r="1.500" fill="#43294f"/><circle cx="18.500" cy="16" r="1.500" fill="#43294f"/>',
  stone:
    '<path d="M8 28V13c0-5 3-9 8-9s8 4 8 9v15z" fill="#9fb0bd"/><ellipse cx="16" cy="15" rx="5.500" ry="4" fill="#ffd45e"/><circle cx="16" cy="15" r="2" fill="#43294f"/>',
  sun: '<circle cx="16" cy="16" r="7" fill="#ffc53a"/><path d="M16 2v4M16 26v4M2 16h4M26 16h4M6 6l3 3M23 23l3 3M26 6l-3 3M9 23l-3 3" stroke="#ff9f3a" stroke-width="3" stroke-linecap="round"/>',
} as const;

export type IconName = keyof typeof PATHS;

export const icon = (name: IconName) => {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  svg.innerHTML = PATHS[name];

  return svg;
};
