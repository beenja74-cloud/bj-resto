import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_KEY;
const email = process.env.QA_ADMIN_EMAIL;
const password = process.env.QA_ADMIN_PASSWORD;
if (!url || !key || !email || !password) throw new Error("Faltan variables de prueba");

const supabase = createClient(url, key, { auth: { persistSession: false } });
const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
if (authError) throw authError;

const cases = [
  {
    id: "66ac6c45-9fe4-49ba-a607-966016cc9127",
    name: "Ana QA Dos",
    pin: "700101",
    slug: "demo-qa-dos-5ce74ba1",
  },
  {
    id: "45ec4de7-f850-4ede-a216-63e19c945688",
    name: "Beto QA Dos",
    pin: "700102",
    slug: "demo-qa-dos-5ce74ba1",
  },
  {
    id: "d16dc8f3-c03a-4aa3-ac04-99b79328c79b",
    name: "Ana QA Uno",
    pin: "700201",
    slug: "demo-qa-uno-69397d62",
  },
  {
    id: "62b57a39-15db-407d-8879-7c67cb7a9ca1",
    name: "Beto QA Uno",
    pin: "700202",
    slug: "demo-qa-uno-69397d62",
  },
];
for (const item of cases) {
  const { error } = await supabase.rpc("admin_set_staff_pin", {
    p_staff_id: item.id,
    p_pin: item.pin,
  });
  if (error) throw new Error(`${item.name}: ${error.message}`);
}
console.log(JSON.stringify(cases.map(({ name, pin, slug }) => ({ name, pin, slug }))));
