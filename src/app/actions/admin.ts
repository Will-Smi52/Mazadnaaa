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

export async function createAdminProductAction(formData: FormData) {
  const { supabase, user } = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const category = String(formData.get("category") ?? "عام").trim() || "عام";
  const condition = String(formData.get("condition") ?? "used").trim();
  const description = String(formData.get("description") ?? "").trim();
  const imageUrl = String(formData.get("image_url") ?? "").trim();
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
      image_url: imageUrl,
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

export async function deleteAdminProductAction(productId: string) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("products").delete().eq("id", productId);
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
