import { createLucideIcon } from "lucide-react";

/**
 * The pimenta of the "Livro da Pimenta" (the barber's fiado book: the old
 * notebook with a chili pepper on the cover). Drawn in the same 24 px,
 * 2 px stroke grid as the Lucide icons, so it sits in the nav and in buttons
 * like any of them and takes the text color (currentColor).
 */
export const PepperIcon = createLucideIcon("pepper", [
  // body: from the shoulder under the cap, a long curve down to the tip at the bottom left
  ["path", { d: "M17.6 8.2c1.7 1.9 1.6 5-.6 7.9C14.6 19.2 9.8 21.4 4.2 21c-.9-.1-1.2-1.1-.5-1.6 3.6-2.6 6.2-6.2 7.6-10.3.8-2.2 4.4-3.1 6.3-.9Z", key: "body" }],
  // cap (the green calyx) and the stem curling up
  ["path", { d: "M11.6 8.6c1.4-.4 2.6-1.3 3.1-2.6.6 1.3 1.9 2 3.3 2", key: "cap" }],
  ["path", { d: "M14.7 6c-.1-1.6.8-2.8 2.6-3.2", key: "stem" }],
]);

/**
 * The "Livro da Pimenta" itself: a notebook with the pimenta on its cover
 * (Lucide's book outline + a big filled pepper). Used where the book is meant
 * (its title, the Resumo and Hoje blocks, the reports link); the bare
 * PepperIcon stays on the "Fiado" action and the lines inside the book.
 */
export const PepperBookIcon = createLucideIcon("pepper-book", [
  ["path", { d: "M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20", key: "book" }],
  // a big, filled pepper: it has to read at 16 px, inside the book's outline
  ["path", { d: "M16.15 7.44C16.82 10.14 15.47 13.38 11.56 14.73C10.21 15.13 8.72 15.27 7.37 15C9.8 13.38 11.29 10.95 12.23 7.44C12.91 6.77 15.34 6.63 16.15 7.44Z", fill: "currentColor", key: "pepper" }],
  ["path", { d: "M14.12 6.9Q14.8 5.38 15.88 4.06", key: "stem" }],
]);
