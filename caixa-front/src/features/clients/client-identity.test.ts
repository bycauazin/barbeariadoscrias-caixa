import { describe, expect, it } from "vitest";
import { clientLabel, formatPhone, matchesClient, namesakesOf, whatsappUrl } from "./client-identity";

const luan = { id: "1", name: "Luan", number: 12, note: "da rua 10", phone: "5521999998888" };
const outro = { id: "2", name: "Luan", number: 3, note: null, phone: null };
const joao = { id: "3", name: "João", number: 7, note: "irmão do Ian", phone: null };

describe("client identity", () => {
  it("finds a client by name, Como lembrar, code or the end of the WhatsApp", () => {
    expect(matchesClient(luan, "luan 10")).toBe(true);
    expect(matchesClient(luan, "rua 10")).toBe(true);
    expect(matchesClient(outro, "rua 10")).toBe(false);
    expect(matchesClient(joao, "joao ian")).toBe(true);
    expect(matchesClient(luan, "#12")).toBe(true);
    expect(matchesClient(luan, "12")).toBe(true);
    expect(matchesClient(luan, "8888")).toBe(true);
    expect(matchesClient(outro, "8888")).toBe(false);
  });

  it("shows the name with how to remember, and the WhatsApp as people write it", () => {
    expect(clientLabel(luan)).toBe("Luan · da rua 10");
    expect(clientLabel(outro)).toBe("Luan");
    expect(formatPhone("5521999998888")).toBe("(21) 99999-8888");
    expect(formatPhone("552133334444")).toBe("(21) 3333-4444");
    expect(formatPhone("351912345678")).toBe("+351912345678");
    expect(whatsappUrl("5521999998888")).toBe("https://wa.me/5521999998888");
  });

  it("lists the namesakes whatever the case or accents", () => {
    expect(namesakesOf([luan, outro, joao], " luan ").map((c) => c.id)).toEqual(["1", "2"]);
    expect(namesakesOf([luan, outro, joao], "Joao").map((c) => c.id)).toEqual(["3"]);
  });
});
