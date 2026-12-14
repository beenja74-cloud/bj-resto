import { createClient } from "@supabase/supabase-js";
const url = "https://nvbrgayfxauqbzwhynmb.supabase.co";
const key = "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const db = createClient(url, key, { auth: { persistSession: false } });
const auth = await db.auth.signInWithPassword({
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
});
if (auth.error) throw auth.error;
const branch = "demo-qa-uno-69397d62";
const c = createClient(url, key, {
  auth: { persistSession: false },
  global: { headers: { "x-pos-sucursal": branch } },
});
await c.auth.setSession({
  access_token: auth.data.session.access_token,
  refresh_token: auth.data.session.refresh_token,
});
const cat = await c
  .from("menu_categories")
  .insert({ name: "__QA_CARTA_DELETE__", sort: 999 })
  .select("id,name")
  .single();
if (cat.error) throw cat.error;
const item = await c
  .from("menu_items")
  .insert({
    name: "__QA_PRODUCTO_DELETE__",
    category_id: cat.data.id,
    price: 1234,
    station: "cocina",
    available: true,
  })
  .select("id,name,price")
  .single();
if (item.error) throw item.error;
const updated = await c
  .from("menu_items")
  .update({ price: 2345, description: "QA edición de producto" })
  .eq("id", item.data.id)
  .select("id,name,price,description")
  .single();
if (updated.error) throw updated.error;
const delItem = await c.from("menu_items").delete().eq("id", item.data.id);
if (delItem.error) throw delItem.error;
const delCat = await c.from("menu_categories").delete().eq("id", cat.data.id);
if (delCat.error) throw delCat.error;
console.log(
  JSON.stringify(
    {
      passed: true,
      branch,
      categoryCreated: cat.data,
      itemCreated: item.data,
      itemUpdated: updated.data,
      deleted: true,
    },
    null,
    2,
  ),
);
