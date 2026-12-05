"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) throw new Error("Forbidden");

  return { supabase, user };
}

function collectImagesFromForm(formData: FormData): string[] {
  const list: string[] = [];
  for (let i = 1; i <= 6; i++) {
    const val = String(formData.get(`image_${i}`) ?? "").trim();
    if (val) list.push(val);
  }
  const fallback = String(formData.get("image_url") ?? "").trim();
  if (fallback && !list.includes(fallback)) {
    list.unshift(fallback);
  }
  return list.slice(0, 6);
}

export async function createAdminProductAction(formData: FormData) {
  const { supabase, user } = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const category = String(formData.get("category") ?? "عام").trim() || "عام";
  const condition = String(formData.get("condition") ?? "used").trim();
  const description = String(formData.get("description") ?? "").trim();
  const images = collectImagesFromForm(formData);
  const startPriceRaw = String(formData.get("start_price") ?? "").trim();
  const endsAtRaw = String(formData.get("ends_at") ?? "").trim();

  if (!title) {
    return { error: "Title is required" };
  }

  const { data: product, error: productError } = await supabase
    .from("products")
    .insert({
      title,
      category,
      condition: ["new", "used", "refurbished"].includes(condition) ? condition : "used",
      description,
      image_url: images[0] ?? "",
      images,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (productError || !product) {
    return { error: productError?.message ?? "Failed to create product" };
  }

  if (startPriceRaw && endsAtRaw) {
    const startPrice = Number(startPriceRaw);
    if (!Number.isNaN(startPrice) && startPrice >= 0) {
      await supabase.from("auctions").insert({
        product_id: product.id,
        start_price: startPrice,
        ends_at: new Date(endsAtRaw).toISOString(),
        status: "open",
      });
    }
  }

  revalidatePath("/[locale]/admin", "page");
  return { success: true };
}

export async function updateAdminProductAction(productId: string, formData: FormData) {
  const { supabase } = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const category = String(formData.get("category") ?? "عام").trim() || "عام";
  const condition = String(formData.get("condition") ?? "used").trim();
  const description = String(formData.get("description") ?? "").trim();
  const images = collectImagesFromForm(formData);

  if (!title) {
    return { error: "Title is required" };
  }

  const { error } = await supabase
    .from("products")
    .update({
      title,
      category,
      condition: ["new", "used", "refurbished"].includes(condition) ? condition : "used",
      description,
      image_url: images[0] ?? "",
      images,
      updated_at: new Date().toISOString(),
    })
    .eq("id", productId);

  if (error) return { error: error.message };
  revalidatePath("/[locale]/admin", "page");
  return { success: true };
}

export interface BulkProductInput {
  title: string;
  category?: string;
  condition?: string;
  description?: string;
  images?: string[];
  start_price?: number | null;
  ends_at?: string | null;
}

export async function bulkCreateAdminProductsAction(items: BulkProductInput[]) {
  const { supabase, user } = await requireAdmin();

  const validItems = items
    .map((item) => ({
      title: String(item.title ?? "").trim(),
      category: String(item.category ?? "عام").trim() || "عام",
      condition: ["new", "used", "refurbished"].includes(String(item.condition ?? ""))
        ? String(item.condition)
        : "used",
      description: String(item.description ?? "").trim(),
      images: (item.images ?? []).map((u) => String(u).trim()).filter(Boolean).slice(0, 6),
      start_price: item.start_price ?? null,
      ends_at: item.ends_at ?? null,
    }))
    .filter((i) => i.title.length > 0);

  if (!validItems.length) {
    return { error: "No valid products found in file" };
  }

  const { data: inserted, error } = await supabase
    .from("products")
    .insert(
      validItems.map((i) => ({
        title: i.title,
        category: i.category,
        condition: i.condition,
        description: i.description,
        image_url: i.images[0] ?? "",
        images: i.images,
        created_by: user.id,
      })),
    )
    .select("id");

  if (error || !inserted) {
    return { error: error?.message ?? "Bulk insert failed" };
  }

  const auctionsToInsert: {
    product_id: string;
    start_price: number;
    ends_at: string;
    status: string;
  }[] = [];

  inserted.forEach((row, idx) => {
    const src = validItems[idx];
    if (
      src &&
      src.start_price !== null &&
      !Number.isNaN(Number(src.start_price)) &&
      Number(src.start_price) >= 0 &&
      src.ends_at
    ) {
      const d = new Date(src.ends_at);
      if (!Number.isNaN(d.getTime())) {
        auctionsToInsert.push({
          product_id: row.id,
          start_price: Number(src.start_price),
          ends_at: d.toISOString(),
          status: "open",
        });
      }
    }
  });

  if (auctionsToInsert.length > 0) {
    await supabase.from("auctions").insert(auctionsToInsert);
  }

  revalidatePath("/[locale]/admin", "page");
  return { success: true, count: inserted.length };
}

export async function deleteAdminProductAction(productId: string) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("products").delete().eq("id", productId);
  if (error) return { error: error.message };
  revalidatePath("/[locale]/admin", "page");
  return { success: true };
}

export async function bulkDeleteAdminProductsAction(productIds: string[]) {
  const { supabase } = await requireAdmin();
  if (!productIds.length) return { success: true };
  const { error } = await supabase.from("products").delete().in("id", productIds);
  if (error) return { error: error.message };
  revalidatePath("/[locale]/admin", "page");
  return { success: true };
}

export async function updateOrderStatusAction(orderId: string, status: string) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("orders").update({ status }).eq("id", orderId);
  if (error) return { error: error.message };
  revalidatePath("/[locale]/admin", "page");
  return { success: true };
}

export async function updateSellerKycAction(
  sellerId: string,
  kycStatus: "pending" | "verified" | "rejected",
) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from("sellers")
    .update({ kyc_status: kycStatus })
    .eq("id", sellerId);
  if (error) return { error: error.message };
  revalidatePath("/[locale]/admin", "page");
  return { success: true };
}

export async function deleteAdminCustomerAction(customerId: string) {
  const { supabase, user } = await requireAdmin();
  if (customerId === user.id) {
    return { error: "Cannot delete your own admin account" };
  }
  const { error } = await supabase.from("profiles").delete().eq("id", customerId);
  if (error) return { error: error.message };
  revalidatePath("/[locale]/admin", "page");
  return { success: true };
}

export async function upgradeCustomerRoleAction(
  customerId: string,
  role: string,
) {
  const { supabase, user } = await requireAdmin();
  const { error } = await supabase
    .from("user_roles")
    .upsert({ user_id: customerId, role }, { onConflict: "user_id,role" });
  if (error) return { error: error.message };

  await supabase.from("activity_log").insert({
    actor: user.email ?? user.id,
    action: `Upgraded user ${customerId.slice(0, 8)} to ${role}`,
  });

  revalidatePath("/[locale]/admin", "page");
  return { success: true };
}
