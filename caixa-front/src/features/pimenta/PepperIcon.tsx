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
