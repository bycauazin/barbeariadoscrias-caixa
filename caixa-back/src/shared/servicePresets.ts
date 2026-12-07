/**
 * Ready-made service lists (names, prices in cents, Lucide icons), so nobody
 * has to type them. No imports from other layers.
 *
 * - DEMO_SERVICES: the fictional list of the demonstration only. A real shop
 *   starts empty: each one types its own list and prices (or the operator loads
 *   them with `npm run shop:services`), there is no suggested list.
 * - CRIAS_PRICE_LIST: the real price table of the Barbearia dos Crias, in
 *   effect from 2026-12-01 (photo of the shop's price board, sent by the user
 *   on 2026-12-04). Loaded by `npm run shop:crias`.
 */

/** Icons a service may use (the screen has a component for each). */
export const SERVICE_ICONS = Object.freeze(["scissors", "scissors-line-dashed", "sparkles", "brush", "paintbrush", "palette", "flame", "eye", "ruler", "star"] as const);

export type ServiceIcon = (typeof SERVICE_ICONS)[number];
export type ServicePreset = { name: string; priceCents: number; icon: ServiceIcon };

export const DEMO_SERVICES: readonly ServicePreset[] = Object.freeze([
  { name: "Corte", priceCents: 3500, icon: "scissors" },
  { name: "Corte disfarçado", priceCents: 4000, icon: "scissors-line-dashed" },
  { name: "Corte + barba", priceCents: 5500, icon: "sparkles" },
  { name: "Corte + sobrancelha", priceCents: 4500, icon: "sparkles" },
  { name: "Barba", priceCents: 2500, icon: "brush" },
  { name: "Sobrancelha", priceCents: 1000, icon: "eye" },
  { name: "Pezinho", priceCents: 1500, icon: "ruler" },
  { name: "Pigmentação", priceCents: 2000, icon: "paintbrush" },
  { name: "Platinado", priceCents: 12000, icon: "flame" },
  { name: "Reflexo", priceCents: 9000, icon: "palette" },
]);

export const CRIAS_PRICE_LIST: readonly ServicePreset[] = Object.freeze([
  { name: "Corte simples (um pente em tudo)", priceCents: 3000, icon: "scissors" },
  { name: "Disfarçado na máquina", priceCents: 5000, icon: "scissors-line-dashed" },
  { name: "Disfarçado + navalhado", priceCents: 5000, icon: "scissors-line-dashed" },
  { name: "Disfarçado na máquina + tesoura", priceCents: 5000, icon: "scissors-line-dashed" },
  { name: "Disfarçado + navalhado + tesoura", priceCents: 5000, icon: "scissors-line-dashed" },
  { name: "Barba simples (raspar tudo)", priceCents: 1500, icon: "brush" },
  { name: "Barba modelada / cavanhaque", priceCents: 3000, icon: "brush" },
  { name: "Barba pigmentada", priceCents: 3500, icon: "paintbrush" },
  { name: "Pigmentação", priceCents: 2000, icon: "paintbrush" },
  { name: "Pigmentação no pé", priceCents: 1000, icon: "paintbrush" },
  { name: "Pé de cabelo", priceCents: 2000, icon: "ruler" },
  { name: "Reflexo alinhado", priceCents: 8000, icon: "palette" },
  { name: "Brancão platinado", priceCents: 8000, icon: "sparkles" },
  { name: "Vermelhão", priceCents: 8000, icon: "flame" },
]);
