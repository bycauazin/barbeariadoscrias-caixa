import type { ClientList } from "@/types/api";

/** What tells a client apart: name, "Como lembrar" (note), WhatsApp and the code. */
export type ClientIdentity = Pick<ClientList[number], "id" | "name" | "number" | "note" | "phone">;

export const clientCode = (number: number) => `#${String(number).padStart(4, "0")}`;

/** "Luan · da rua 10", or just "Luan". */
export const clientLabel = (client: Pick<ClientIdentity, "name" | "note">) => (client.note ? `${client.name} · ${client.note}` : client.name);

/** "5521999998888" → "(21) 99999-8888"; a number from another country → "+351912345678". */
export function formatPhone(phone: string) {
  const local = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(phone);
  return local ? `(${local[1]}) ${local[2]}-${local[3]}` : `+${phone}`;
}

/** Opens the conversation with the client in WhatsApp (app on the phone, web on the computer). */
export const whatsappUrl = (phone: string) => `https://wa.me/${phone}`;

const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Search by name, "Como lembrar", code (#12) or the end of the WhatsApp (8888). */
export function matchesClient(client: ClientIdentity, search: string) {
  const query = search.trim();
  if (!query) return true;
  if (/^#\d+$/.test(query)) return client.number === Number(query.slice(1));
  if (/^\d+$/.test(query)) return client.number === Number(query) || (query.length >= 4 && Boolean(client.phone?.includes(query)));
  const words = fold(query).split(/\s+/);
  const text = fold(`${client.name} ${client.note ?? ""}`);
  return words.every((word) => text.includes(word));
}

/** Other clients with this exact name (any case or accent): who a new one must be told apart from. */
export function namesakesOf(clients: readonly ClientIdentity[], name: string) {
  const target = fold(name.trim());
  return clients.filter((client) => fold(client.name) === target);
}
