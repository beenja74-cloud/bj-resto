import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { matchLineIds } from "@/lib/offline-queue";

function fakeQuery() {
  const calls: string[] = [];
  const q = {
    calls,
    in: (c: string, v: string[]) => (calls.push(`in:${c}:${v.join(",")}`), q),
    or: (f: string) => (calls.push(`or:${f}`), q),
  };
  return q;
}

describe("matchLineIds", () => {
  it("en order_lines acepta el id real o el id local (client_key)", () => {
    const id = "6f1c2a8e-1b2c-4d3e-9f00-112233445566";
    const q = matchLineIds("order_lines", fakeQuery(), [id]);
    expect(q.calls).toEqual([`or:id.in.(${id}),client_key.in.(${id})`]);
  });

  it("otras tablas siguen filtrando sólo por id", () => {
    const q = matchLineIds("kitchen_tickets", fakeQuery(), ["a"]);
    expect(q.calls).toEqual(["in:id:a"]);
  });
});
