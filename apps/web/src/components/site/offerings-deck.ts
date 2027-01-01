import { noise } from "../../lib/noise.ts";

/** A hand of cards, one of which may be picked out. */
export interface Deck {
  active: number | null;
  /** How often each card has been put back, which it never does quite as it was. */
  returns: readonly number[];
}

export const dealt: (cards: number) => Deck = (cards) => ({
  active: null,
  returns: Array.from({ length: cards }, () => 0),
});

/** Picks out a card, or none, and puts back the one that was out. */
export const deckReducer: (deck: Deck, pick: number | null) => Deck = (deck, pick) =>
  pick === deck.active
    ? deck
    : {
        active: pick,
        returns: deck.returns.map((count, card) => (card === deck.active ? count + 1 : count)),
      };

/** How a card lies in the hand: a little askew, and differently each time it is put back. */
export const layOf = (card: number, returns: number) => ({
  rotate: noise(card, returns * 3 + 1) * 10,
  x: noise(card, returns * 3 + 2) * 5,
  y: noise(card, returns * 3 + 3) * 5,
});
