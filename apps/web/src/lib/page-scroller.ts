/** Names the page's scroll container to the router, which restores its position by this id. */
export const PAGE_SCROLLER_ID = "page";

export const PAGE_SCROLLER = `[data-scroll-restoration-id="${PAGE_SCROLLER_ID}"]`;

/** The element that scrolls on every page with the site's rail. The window never does. */
export const pageScroller = () => document.querySelector<HTMLElement>(PAGE_SCROLLER);

/** For a link to the page it is on: the router would put the scroll back where it was. */
export const scrollPageToTop = () => {
  pageScroller()?.scrollTo({ top: 0 });
};

/** Gives the keyboard something to scroll when nothing has focus, unless a hash has just said where to go on from. */
export const focusPage = () => {
  if (document.activeElement === document.body && window.location.hash === "") {
    pageScroller()?.focus({ preventScroll: true });
  }
};
