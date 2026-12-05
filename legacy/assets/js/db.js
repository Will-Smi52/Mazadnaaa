// مزادنا - طبقة البيانات
// وضعان بنفس الواجهة:
//  - live: Supabase حقيقي (قاعدة بيانات + حسابات + مزايدة لحظية)
//  - demo: بيانات تجريبية على الجهاز (localStorage) لحد ما تتملأ الإعدادات

import { CONFIG } from "./config.js";
import { num, t } from "./i18n.js";
import { compressImage } from "./ui.js";

const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

export function isSupabaseConfigured() {
  const url = (CONFIG.SUPABASE_URL || "").trim();
  const key = (CONFIG.SUPABASE_ANON_KEY || "").trim();
  if (!url || !key) return false;
  if (url.includes("PUT_YOUR_") || key.includes("PUT_YOUR_")) return false;
  if (url.includes("ضع_") || key.includes("ضع_")) return false;
  return /^https?:\/\//i.test(url);
}

/* ==================== أدوات مشتركة ==================== */

export function fmtMoney(n) {
  return num(n) + " " + t(CONFIG.BRAND.currency);
}

export function auctionState(a, now = Date.now()) {
  const start = new Date(a.starts_at).getTime();
  const end = new Date(a.ends_at).getTime();
  if (a.status !== "open") return a.status; // closed / cancelled / draft
  if (now < start) return "upcoming";
  if (now > end) return "ended";
  return "live";
}

export function floorBid(a) {
  const base = a.current_price != null ? a.current_price : a.start_price;
  return Number(base) + Number(a.min_increment);
}

/* ==================== وضع العرض (Demo) ==================== */

const DEMO_KEY = "mazadna_demo_v2";

function demoSeed() {
  const now = Date.now();
  const h = 3600e3, m = 60e3;
  return {
    user: null,
    pendingEmail: null,
    products: [
      { id: "p1", title: "ساعة يد كلاسيك فضي", description: "ساعة يد رجالية كلاسيكية بسوار معدني فضي، حالة ممتازة. (صورة توضيحية)", image_url: "assets/img/product-watch.jpg", category: "ساعات", estimate_min: 2000, estimate_max: 4000 },
      { id: "p2", title: "سيارة كلاسيك موديل ١٩٧٠", description: "سيارة كلاسيكية بحالة نادرة، فضي اللون. (صورة توضيحية)", image_url: "assets/img/product-car.jpg", category: "سيارات", estimate_min: 900000, estimate_max: 1400000 },
      { id: "p3", title: "موبايل فلاجشيب جديد", description: "أحدث موبايل فئة رائدة، لم يُستخدم. (صورة توضيحية)", image_url: "assets/img/product-phone.jpg", category: "موبايلات", estimate_min: 25000, estimate_max: 40000 },
    ],
    auctions: [
      { id: "a1", product_id: "p1", start_price: 1500, min_increment: 50, current_price: 1700, bid_count: 3, starts_at: new Date(now - h).toISOString(), ends_at: new Date(now + 12 * m).toISOString(), status: "open" },
      { id: "a2", product_id: "p2", start_price: 850000, min_increment: 5000, current_price: null, bid_count: 0, starts_at: new Date(now - h).toISOString(), ends_at: new Date(now + 2 * h).toISOString(), status: "open" },
      { id: "a3", product_id: "p3", start_price: 22000, min_increment: 250, current_price: null, bid_count: 0, starts_at: new Date(now + 20 * h).toISOString(), ends_at: new Date(now + 26 * h).toISOString(), status: "open" },
    ],
    bids: [
      { id: 1, auction_id: "a1", bidder_name: "م. أحمد", amount: 1550, created_at: new Date(now - 50 * m).toISOString() },
      { id: 2, auction_id: "a1", bidder_name: "كريم س.", amount: 1600, created_at: new Date(now - 30 * m).toISOString() },
      { id: 3, auction_id: "a1", bidder_name: "م. أحمد", amount: 1700, created_at: new Date(now - 8 * m).toISOString() },
    ],
    nextBidId: 4,
    logs: [],
  };
}

class DemoDB {
  constructor() {
    this.listeners = new Map(); // auctionId -> Set<cb>
    let s = null;
    try { s = JSON.parse(localStorage.getItem(DEMO_KEY)); } catch (_) {}
    if (!s || !s.auctions) { s = demoSeed(); this.save(s); }
    if (!Array.isArray(s.logs)) s.logs = [];
    this.s = s;
  }
  save(s = this.s) {
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify(s));
    } catch (e) {
      throw new Error("مساحة التخزين المحلي امتلأت؛ استخدم صورة أصغر أو رابط صورة خارجي");
    }
  }
  emit(auctionId) {
    const set = this.listeners.get(auctionId);
    if (set) set.forEach((cb) => cb());
    const all = this.listeners.get("*");
    if (all) all.forEach((cb) => cb());
  }

  mode() { return "demo"; }

  async listAuctions() {
    return this.s.auctions.map((a) => ({
      ...a,
      product: this.s.products.find((p) => p.id === a.product_id),
    }));
  }

  async getAuction(id) {
    const a = this.s.auctions.find((x) => x.id === id);
    if (!a) return null;
    return {
      ...a,
      product: this.s.products.find((p) => p.id === a.product_id),
      bids: this.s.bids.filter((b) => b.auction_id === id).sort((x, y) => y.id - x.id),
    };
  }

  async placeBid(auctionId, amount) {
    if (!this.s.user) throw new Error("سجل دخولك الأول عشان تزايد");
    const a = this.s.auctions.find((x) => x.id === auctionId);
    if (!a) throw new Error("المزاد مش موجود");
    const st = auctionState(a);
    if (st === "upcoming") throw new Error("المزاد لسه ما بدأش");
    if (st !== "live") throw new Error("المزاد خلص");
    const min = floorBid(a);
    if (Number(amount) < min) throw new Error("أقل مزايدة دلوقتي: " + fmtMoney(min));

    const endsAt = new Date(a.ends_at).getTime();
    if (endsAt - Date.now() < CONFIG.ANTI_SNIPING_SECONDS * 1000) {
      a.ends_at = new Date(Date.now() + CONFIG.ANTI_SNIPING_SECONDS * 1000).toISOString();
    }
    a.current_price = Number(amount);
    a.bid_count = (a.bid_count || 0) + 1;
    this.s.bids.push({
      id: this.s.nextBidId++,
      auction_id: auctionId,
      bidder_name: this.s.user.name,
      amount: Number(amount),
      created_at: new Date().toISOString(),
    });
    this.logActivity("bid", { auction_id: auctionId, amount: Number(amount) });
    this.save();
    this.emit(auctionId);
    return { amount: Number(amount), ends_at: a.ends_at, bid_count: a.bid_count };
  }

  async logActivity(action, details = {}) {
    this.s.logs.push({
      id: this.s.logs.length + 1,
      actor: this.s.user ? (this.s.user.email || this.s.user.name) : "زائر",
      action,
      details,
      created_at: new Date().toISOString(),
    });
    this.save();
  }

  async listActivity(limit = 200) {
    return [...this.s.logs].reverse().slice(0, limit);
  }

  async dashboardData() {
    const auctions = this.s.auctions.map((a) => ({ ...a, product: this.s.products.find((p) => p.id === a.product_id) }));
    const live = auctions.filter((a) => auctionState(a) === "live").length;
    const sold = auctions.filter((a) => a.status === "closed" && (a.bid_count || 0) > 0);
    const salesTotal = sold.reduce((sum, a) => sum + Number(a.current_price || 0), 0);
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400e3);
      days.push(d.toISOString().slice(0, 10));
    }
    const bidsPerDay = days.map((day) => ({ day, count: this.s.bids.filter((b) => (b.created_at || "").slice(0, 10) === day).length }));
    const top = [...auctions].sort((x, y) => (y.bid_count || 0) - (x.bid_count || 0)).slice(0, 5)
      .map((a) => ({ title: a.product ? a.product.title : "-", bids: a.bid_count || 0, price: a.current_price != null ? a.current_price : a.start_price }));
    const recentBids = [...this.s.bids].sort((x, y) => y.id - x.id).slice(0, 10)
      .map((b) => ({ bidder_name: b.bidder_name, amount: b.amount, created_at: b.created_at }));
    return {
      users: this.s.user ? 1 : 0,
      auctions: auctions.length,
      live,
      bids: this.s.bids.length,
      salesTotal,
      avgBids: auctions.length ? this.s.bids.length / auctions.length : 0,
      bidsPerDay,
      top,
      recentBids,
    };
  }

  onAuctionUpdate(id, cb) {
    if (!this.listeners.has(id)) this.listeners.set(id, new Set());
    this.listeners.get(id).add(cb);
    return () => this.listeners.get(id).delete(cb);
  }

  async signInWithEmail(email) {
    this.s.pendingEmail = email;
    this.save();
    return { demo: true, message: "وضع العرض: اكتب أي ٦ أرقام كود" };
  }

  async verifyEmailOtp(email, _token) {
    const cleanEmail = (email || this.s.pendingEmail || "").trim();
    if (!cleanEmail || !cleanEmail.includes("@")) throw new Error("اكتب إيميل صحيح");
    const name = cleanEmail.split("@")[0];
    this.s.user = { id: "demo-user", email: cleanEmail, name };
    this.s.pendingEmail = null;
    this.logActivity("sign_in", { email: cleanEmail });
    this.save();
    this.emit("*");
    return this.s.user;
  }

  async login(email, password) {
    if (!password || password.length < 6) throw new Error("كلمة المرور غير صحيحة");
    return this.verifyEmailOtp(email, "000000");
  }

  async register({ email, password, display_name, country_code, phone, carrier_type, carrier_name }) {
    if (!password || password.length < 6) throw new Error("كلمة المرور لازم تكون ٦ أحرف على الأقل");
    const u = await this.verifyEmailOtp(email, "000000");
    Object.assign(this.s.user, {
      name: display_name || u.name,
      country_code,
      phone,
      carrier_type,
      carrier_name,
    });
    this.save();
    return { user: this.s.user, needsEmailConfirm: false };
  }

  async signInWithPassword(email, password, profileMeta = null) {
    return profileMeta ? (await this.register({ email, password, ...profileMeta })).user : this.login(email, password);
  }

  async listUsers() {
    if (!this.s.user) return [];
    return [{
      id: this.s.user.id,
      email: this.s.user.email,
      display_name: this.s.user.name,
      country_code: this.s.user.country_code || "+20",
      phone: this.s.user.phone || "",
      phone_verified: !!this.s.user.phone_verified,
      carrier_type: this.s.user.carrier_type || "mobile",
      carrier_name: this.s.user.carrier_name || "-",
      is_blocked: !!this.s.user.is_blocked,
      is_admin: await this.isAdmin(),
      created_at: new Date().toISOString(),
    }];
  }

  async addUser(u) {
    if (!this.s.usersExtra) this.s.usersExtra = [];
    const id = "u" + Math.random().toString(36).slice(2, 8);
    const row = { id, created_at: new Date().toISOString(), phone_verified: false, is_blocked: false, is_admin: false, ...u };
    this.s.usersExtra.push(row);
    this.logActivity("user_added", { email: u.email });
    this.save();
    return row;
  }

  async deleteUser(userId) {
    if (this.s.usersExtra) this.s.usersExtra = this.s.usersExtra.filter((x) => x.id !== userId);
    this.logActivity("user_deleted", { user_id: userId });
    this.save();
  }

  async startStripeCheckout(auction) {
    const u = await this.currentUser();
    const { data, error } = await this.sb.functions.invoke("create-stripe-checkout", {
      body: {
        auction_id: auction.id,
        product_title: auction.product?.title || "Mazadna Auction",
        amount: auction.current_price ?? auction.start_price,
        customer_email: u ? u.email : undefined,
      },
    });
    if (error || !data || !data.ok || !data.url) {
      throw new Error("بوابة الدفع الإلكتروني (Stripe) غير مفعلة حالياً — يمكنك اختيار الدفع عند الاستلام أو التواصل مع الإدارة");
    }
    return data.url;
  }

  async verifyStripeSession(sessionId) {
    const { data, error } = await this.sb.functions.invoke("verify-stripe-payment", {
      body: { session_id: sessionId },
    });
    if (error || !data || !data.paid) return false;
    return data;
  }

  async confirmOrderPayment(auctionId, { payment_method, city, address }) {
    const a = this.s.auctions.find((x) => x.id === auctionId);
    if (!a) throw new Error("المزاد مش موجود");
    a.payment_status = "paid";
    a.payment_method = payment_method || "card";
    a.shipping_status = "preparing";
    a.paid_at = new Date().toISOString();
    if (this.s.user) {
      if (city) this.s.user.city = city;
      if (address) this.s.user.address = address;
    }
    this.logActivity("payment_confirmed", { auction_id: auctionId, amount: a.current_price || a.start_price });
    this.save();
    this.emit(auctionId);
    return a;
  }

  async listOrders() {
    return this.s.auctions
      .filter((a) => a.status === "closed" && a.reserve_met !== false && (a.bid_count || 0) > 0)
      .map((a) => ({
        ...a,
        product: this.s.products.find((p) => p.id === a.product_id),
        winner: this.s.user ? { id: this.s.user.id, display_name: this.s.user.name, email: this.s.user.email, phone: this.s.user.phone || "", city: this.s.user.city || "", address: this.s.user.address || "" } : null,
      }));
  }

  async updateOrderShipping(auctionId, patch) {
    const a = this.s.auctions.find((x) => x.id === auctionId);
    if (!a) throw new Error("الطلب مش موجود");
    Object.assign(a, patch);
    if (patch.shipping_status === "shipped" && !a.shipped_at) a.shipped_at = new Date().toISOString();
    if (patch.shipping_status === "delivered" && !a.delivered_at) a.delivered_at = new Date().toISOString();
    this.logActivity("order_shipping_updated", { auction_id: auctionId, shipping_status: patch.shipping_status });
    this.save();
    this.emit(auctionId);
  }

  async addUser(u) {
    const id = crypto.randomUUID ? crypto.randomUUID() : undefined;
    const row = { id, email: u.email, display_name: u.display_name, country_code: u.country_code || "+20", phone: u.phone || null, carrier_type: u.carrier_type || "mobile", carrier_name: u.carrier_name || null, city: u.city || null, address: u.address || null, phone_verified: !!u.phone_verified, is_blocked: false };
    const { data, error } = await this.sb.from("profiles").insert(row).select("*").single();
    if (error) throw new Error(error.message);
    this.logActivity("user_added", { email: u.email }).catch(() => {});
    return data;
  }

  async deleteUser(userId) {
    const { error } = await this.sb.from("profiles").delete().eq("id", userId);
    if (error) throw new Error(error.message);
    this.logActivity("user_deleted", { user_id: userId }).catch(() => {});
  }

  async startStripeCheckout(auction) {
    const u = await this.currentUser();
    const { data, error } = await this.sb.functions.invoke("create-stripe-checkout", {
      body: {
        auction_id: auction.id,
        product_title: auction.product?.title || "Mazadna Auction",
        amount: auction.current_price ?? auction.start_price,
        customer_email: u ? u.email : undefined,
      },
    });
    if (error || !data || !data.ok || !data.url) {
      throw new Error("بوابة الدفع الإلكتروني (Stripe) غير مفعلة حالياً — يمكنك اختيار الدفع عند الاستلام أو التواصل مع الإدارة");
    }
    return data.url;
  }

  async verifyStripeSession(sessionId) {
    const { data, error } = await this.sb.functions.invoke("verify-stripe-payment", {
      body: { session_id: sessionId },
    });
    if (error || !data || !data.paid) return false;
    return data;
  }

  async confirmOrderPayment(auctionId, { payment_method, city, address }) {
    const { data, error } = await this.sb.rpc("confirm_order_payment", {
      p_auction_id: auctionId,
      p_payment_method: payment_method || "card",
      p_city: city || null,
      p_address: address || null,
    });
    if (error) throw new Error(error.message);
    this.logActivity("payment_confirmed", { auction_id: auctionId }).catch(() => {});
    if (data) this.sb.functions.invoke("notify-auction-winner", { body: data }).catch(() => {});
    return data;
  }

  async listOrders() {
    const { data, error } = await this.sb
      .from("auctions")
      .select("*, product:products(*), winner:profiles!auctions_winner_id_fkey(id, display_name, email, phone, city, address)")
      .eq("status", "closed")
      .not("winner_id", "is", null)
      .order("ends_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async updateOrderShipping(auctionId, patch) {
    const next = { ...patch };
    if (patch.shipping_status === "shipped" && !patch.shipped_at) next.shipped_at = new Date().toISOString();
    if (patch.shipping_status === "delivered" && !patch.delivered_at) next.delivered_at = new Date().toISOString();
    const { error } = await this.sb.from("auctions").update(next).eq("id", auctionId);
    if (error) throw new Error(error.message);
    this.logActivity("order_shipping_updated", { auction_id: auctionId, shipping_status: patch.shipping_status }).catch(() => {});
  }

  async updateUserFlags(userId, patch) {
    if (this.s.user && this.s.user.id === userId) {
      Object.assign(this.s.user, patch);
      this.logActivity("user_updated", { user_id: userId, ...patch });
      this.save();
    }
  }

  async signOut() {
    this.s.user = null;
    this.save();
    this.emit("*");
  }

  async currentUser() { return this.s.user; }
  async isAdmin() {
    // في وضع العرض: الإيميلات في ADMIN_EMAILS تعتبر مالك، ولو القايمة فاضية أي إيميل يدخل اللوحة
    if (!this.s.user) return false;
    if (!CONFIG.ADMIN_EMAILS.length) return true;
    const email = (this.s.user.email || "").toLowerCase();
    return CONFIG.ADMIN_EMAILS.some((e) => e.toLowerCase() === email);
  }

  async adminStats() {
    const live = this.s.auctions.filter((a) => auctionState(a) === "live").length;
    return {
      auctions: this.s.auctions.length,
      live,
      bids: this.s.bids.length,
      products: this.s.products.length,
      users: this.s.user ? 1 : 0,
    };
  }

  async listProducts() {
    return [...this.s.products].reverse();
  }

  async addProduct(p) {
    const id = "p" + Math.random().toString(36).slice(2, 8);
    this.s.products.push({ id, created_at: new Date().toISOString(), ...p });
    this.logActivity("product_added", { title: p.title });
    this.save();
    this.emit("*");
    return id;
  }

  async updateProduct(id, patch) {
    const p = this.s.products.find((x) => x.id === id);
    if (!p) throw new Error("المنتج مش موجود");
    Object.assign(p, patch);
    this.logActivity("product_updated", { title: p.title });
    this.save();
    this.emit("*");
    return p;
  }

  async deleteProduct(id) {
    const idx = this.s.products.findIndex((x) => x.id === id);
    if (idx === -1) throw new Error("المنتج مش موجود");
    const removed = this.s.products[idx];
    this.s.products.splice(idx, 1);
    const removedAuctionIds = new Set(this.s.auctions.filter((a) => a.product_id === id).map((a) => a.id));
    this.s.auctions = this.s.auctions.filter((a) => a.product_id !== id);
    this.s.bids = this.s.bids.filter((b) => !removedAuctionIds.has(b.auction_id));
    this.logActivity("product_deleted", { title: removed.title });
    this.save();
    this.emit("*");
  }

  async uploadProductImage(file) {
    const { dataUrl } = await compressImage(file);
    return dataUrl;
  }

  async myProfile() {
    if (!this.s.user) return null;
    return {
      id: this.s.user.id,
      email: this.s.user.email,
      display_name: this.s.user.name,
      phone: this.s.user.phone || "",
      country_code: this.s.user.country_code || "+20",
      carrier_name: this.s.user.carrier_name || "",
      phone_verified: !!this.s.user.phone_verified,
      address: this.s.user.address || "",
      city: this.s.user.city || "",
    };
  }

  async updateMyProfile(patch) {
    if (!this.s.user) throw new Error("سجل دخولك الأول");
    if (patch.display_name) this.s.user.name = patch.display_name;
    Object.assign(this.s.user, patch);
    this.save();
    return this.myProfile();
  }

  async myBidsAndOrders() {
    if (!this.s.user) return { bids: [], orders: [] };
    const myName = this.s.user.name;
    const myBids = this.s.bids
      .filter((b) => b.bidder_name === myName)
      .map((b) => {
        const a = this.s.auctions.find((x) => x.id === b.auction_id);
        const p = a ? this.s.products.find((x) => x.id === a.product_id) : null;
        return { ...b, auction: a ? { ...a, product: p } : null };
      })
      .reverse();
    const orders = this.s.auctions
      .filter((a) => a.status === "closed" && a.winner_id === this.s.user.id)
      .map((a) => ({ ...a, product: this.s.products.find((x) => x.id === a.product_id) }));
    return { bids: myBids, orders };
  }

  async updateProfileName(name) {
    if (!this.s.user) throw new Error("سجل دخولك الأول");
    const clean = String(name || "").trim();
    if (!clean) throw new Error("اكتب اسم صحيح");
    this.s.user.name = clean;
    this.save();
    this.emit("*");
    return this.s.user;
  }

  async createAuction(a) {
    const id = "a" + Math.random().toString(36).slice(2, 8);
    this.s.auctions.push({ id, current_price: null, bid_count: 0, status: "open", ...a });
    this.logActivity("auction_created", { auction_id: id });
    this.save();
    this.emit("*");
    return id;
  }

  async updateAuction(id, patch) {
    const a = this.s.auctions.find((x) => x.id === id);
    if (!a) throw new Error("المزاد مش موجود");
    Object.assign(a, patch);
    this.logActivity("auction_updated", { auction_id: id });
    this.save();
    this.emit(id);
    return a;
  }

  async deleteAuction(id) {
    const idx = this.s.auctions.findIndex((x) => x.id === id);
    if (idx === -1) throw new Error("المزاد مش موجود");
    this.s.auctions.splice(idx, 1);
    this.s.bids = this.s.bids.filter((b) => b.auction_id !== id);
    this.logActivity("auction_deleted", { auction_id: id });
    this.save();
    this.emit("*");
  }

  async listNotifications() {
    if (!this.s.user) return [];
    return (this.s.notifications || []).slice(0, 30);
  }

  async markNotificationsRead() {
    if (this.s.notifications) this.s.notifications.forEach((n) => { n.is_read = true; });
    this.save();
  }

  subscribeNotifications(_cb) { return () => {}; }

  async listNotifications() {
    const u = await this.currentUser();
    if (!u) return [];
    const { data } = await this.sb
      .from("notifications")
      .select("*")
      .eq("user_id", u.id)
      .order("id", { ascending: false })
      .limit(30);
    return data || [];
  }

  async markNotificationsRead() {
    const u = await this.currentUser();
    if (!u) return;
    await this.sb.from("notifications").update({ is_read: true }).eq("user_id", u.id).eq("is_read", false);
  }

  subscribeNotifications(cb) {
    const ch = this.sb.channel("my-notifs-" + Math.random().toString(36).slice(2, 7))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, cb)
      .subscribe();
    return () => { this.sb.removeChannel(ch); };
  }

  async finalizeExpiredAuction(id) {
    const a = this.s.auctions.find((x) => x.id === id);
    if (!a || a.status !== "open" || new Date(a.ends_at).getTime() > Date.now()) return null;
    return this.closeAuction(id);
  }

  async listNotifications() {
    if (!this.s.user) return [];
    return (this.s.notifications || []).slice(0, 30);
  }

  async markNotificationsRead() {
    if (this.s.notifications) this.s.notifications.forEach((n) => { n.is_read = true; });
    this.save();
  }

  subscribeNotifications(_cb) { return () => {}; }

  async listNotifications() {
    const u = await this.currentUser();
    if (!u) return [];
    const { data } = await this.sb
      .from("notifications")
      .select("*")
      .eq("user_id", u.id)
      .order("id", { ascending: false })
      .limit(30);
    return data || [];
  }

  async markNotificationsRead() {
    const u = await this.currentUser();
    if (!u) return;
    await this.sb.from("notifications").update({ is_read: true }).eq("user_id", u.id).eq("is_read", false);
  }

  subscribeNotifications(cb) {
    const ch = this.sb.channel("my-notifs-" + Math.random().toString(36).slice(2, 7))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, cb)
      .subscribe();
    return () => { this.sb.removeChannel(ch); };
  }

  async finalizeExpiredAuction(id) {
    try {
      const { data } = await this.sb.rpc("finalize_expired_auction", { p_auction_id: id });
      return data;
    } catch (_) { return null; }
  }

  async closeAuction(id) {
    const a = this.s.auctions.find((x) => x.id === id);
    if (!a) return null;
    const prod = this.s.products.find((p) => p.id === a.product_id);
    const reserve = prod && prod.reserve_price ? Number(prod.reserve_price) : 0;
    const topBid = this.s.bids.filter((b) => b.auction_id === id).sort((x, y) => y.amount - x.amount)[0];
    const met = !!topBid && (reserve <= 0 || Number(topBid.amount) >= reserve);
    a.status = "closed";
    a.reserve_met = met;
    a.payment_status = met ? "pending_payment" : "reserve_not_met";
    a.winner_id = met ? "demo-user" : null;
    this.logActivity("auction_closed", { auction_id: id, reserve_met: met });
    this.save();
    this.emit(id);
    return {
      auction_id: id,
      product_title: prod ? prod.title : "-",
      reserve_met: met,
      winning_amount: topBid ? topBid.amount : 0,
      winner_name: topBid ? topBid.bidder_name : null,
      winner_email: this.s.user ? this.s.user.email : null,
    };
  }
}

/* ==================== الوضع الحقيقي (Supabase) ==================== */

class LiveDB {
  constructor(sb) { this.sb = sb; this.user = null; }

  mode() { return "live"; }

  async listAuctions() {
    const { data, error } = await this.sb
      .from("auctions")
      .select("*, product:products(*)")
      .order("ends_at", { ascending: true })
      .limit(100);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async getAuction(id) {
    const { data, error } = await this.sb
      .from("auctions")
      .select("*, product:products(*)")
      .eq("id", id)
      .single();
    if (error) throw new Error(error.message);
    const { data: bids } = await this.sb
      .from("bids")
      .select("*, bidder:profiles(display_name)")
      .eq("auction_id", id)
      .order("id", { ascending: false })
      .limit(50);
    return {
      ...data,
      bids: (bids || []).map((b) => ({
        ...b,
        bidder_name: (b.bidder && b.bidder.display_name) || "مستخدم",
      })),
    };
  }

  async placeBid(auctionId, amount) {
    const { data, error } = await this.sb.rpc("place_bid", {
      p_auction_id: auctionId,
      p_amount: Number(amount),
    });
    if (error) {
      const map = {
        not_authenticated: "سجل دخولك الأول عشان تزايد",
        account_blocked: "الحساب ده محظور من المزايدة — تواصل مع الإدارة",
        profile_incomplete: "يرجى استكمال بيانات حسابك (الاسم ورقم الموبايل) قبل المزايدة",
        auction_not_found: "المزاد مش موجود",
        auction_not_open: "المزاد مش مفتوح",
        auction_not_started: "المزاد لسه ما بدأش",
        auction_ended: "المزاد خلص",
        bid_too_low: "المزايدة أقل من الحد الأدنى المطلوب",
      };
      throw new Error(map[error.message] || error.message);
    }
    this.logActivity("bid", { auction_id: auctionId, amount: Number(amount) }).catch(() => {});
    return data;
  }

  async logActivity(action, details = {}) {
    const u = await this.currentUser();
    if (!u) return;
    const { error } = await this.sb.from("activity_log").insert({
      user_id: u.id,
      actor: u.email,
      action,
      details,
    });
    if (error) console.warn("activity log skipped:", error.message);
  }

  async listActivity(limit = 200) {
    const { data, error } = await this.sb
      .from("activity_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async dashboardData() {
    const [u, b, auc] = await Promise.all([
      this.sb.from("profiles").select("id", { count: "exact", head: true }),
      this.sb.from("bids").select("id", { count: "exact", head: true }),
      this.sb.from("auctions").select("*, product:products(title)"),
    ]);
    const since = new Date(Date.now() - 13 * 86400e3).toISOString();
    const { data: recent } = await this.sb
      .from("bids")
      .select("created_at, amount, auction_id, bidder:profiles(display_name)")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(500);
    const auctions = auc.data || [];
    const live = auctions.filter((a) => auctionState(a) === "live").length;
    const sold = auctions.filter((a) => a.status === "closed" && (a.bid_count || 0) > 0);
    const salesTotal = sold.reduce((sum, a) => sum + Number(a.current_price || 0), 0);
    const days = [];
    for (let i = 13; i >= 0; i--) {
      days.push(new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10));
    }
    const rb = recent || [];
    const bidsPerDay = days.map((day) => ({ day, count: rb.filter((x) => (x.created_at || "").slice(0, 10) === day).length }));
    const top = [...auctions].sort((x, y) => (y.bid_count || 0) - (x.bid_count || 0)).slice(0, 5)
      .map((a) => ({ title: a.product ? a.product.title : "-", bids: a.bid_count || 0, price: a.current_price != null ? a.current_price : a.start_price }));
    const recentBids = rb.slice(0, 10).map((x) => ({
      bidder_name: (x.bidder && x.bidder.display_name) || "مستخدم",
      amount: x.amount,
      created_at: x.created_at,
    }));
    return {
      users: u.count || 0,
      auctions: auctions.length,
      live,
      bids: b.count || 0,
      salesTotal,
      avgBids: auctions.length ? (b.count || 0) / auctions.length : 0,
      bidsPerDay,
      top,
      recentBids,
    };
  }

  onAuctionUpdate(id, cb) {
    const ch = this.sb.channel("auction-" + id);
    if (id === "*") {
      // place_bid يحدث جدول auctions تلقائياً، فلا نحتاج الاشتراك المزدوج في bids هنا
      ch.on("postgres_changes", { event: "*", schema: "public", table: "auctions" }, cb);
    } else {
      ch.on("postgres_changes", { event: "INSERT", schema: "public", table: "bids", filter: "auction_id=eq." + id }, cb)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "auctions", filter: "id=eq." + id }, cb);
    }
    ch.subscribe();
    return () => { this.sb.removeChannel(ch); };
  }

  async signInWithEmail(email) {
    const { error } = await this.sb.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    if (error) throw new Error(error.message);
    return { message: "بعتنا كود الدخول على إيميلك" };
  }

  async verifyEmailOtp(email, token) {
    const { data, error } = await this.sb.auth.verifyOtp({ email, token, type: "email" });
    if (error) throw new Error("الكود غلط أو انتهت صلاحيته");
    this.user = data.user;
    this.logActivity("sign_in", { email }).catch(() => {});
    return data.user;
  }

  async login(email, password) {
    const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) {
      if (/email not confirmed/i.test(error.message)) {
        throw new Error("يرجى تأكيد بريدك الإلكتروني من الرابط المرسل إليك أولاً");
      }
      if (/invalid login credentials/i.test(error.message)) {
        throw new Error("البريد الإلكتروني أو كلمة المرور غير صحيحة");
      }
      throw new Error(error.message);
    }
    this.user = data.user;
    this.logActivity("sign_in", { email }).catch(() => {});
    return data.user;
  }

  async register({ email, password, display_name, country_code, phone, carrier_type, carrier_name }) {
    const meta = { display_name, country_code, phone, carrier_type, carrier_name };
    const { data, error } = await this.sb.auth.signUp({
      email,
      password,
      options: {
        data: meta,
        emailRedirectTo: location.origin + "/index.html",
      },
    });
    if (error) {
      if (/already registered/i.test(error.message)) {
        throw new Error("هذا البريد الإلكتروني مسجل بالفعل — استخدم تسجيل الدخول");
      }
      throw new Error(error.message);
    }
    if (data.session && data.user) {
      this.user = data.user;
      await this.sb.from("profiles").update(meta).eq("id", data.user.id);
      this.logActivity("sign_in", { email }).catch(() => {});
      return { user: data.user, needsEmailConfirm: false };
    }
    return { user: data.user, needsEmailConfirm: true };
  }

  async signInWithPassword(email, password) {
    return this.login(email, password);
  }

  async listUsers() {
    const { data, error } = await this.sb
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async addUser(u) {
    if (!this.s.usersExtra) this.s.usersExtra = [];
    const id = "u" + Math.random().toString(36).slice(2, 8);
    const row = { id, created_at: new Date().toISOString(), phone_verified: false, is_blocked: false, is_admin: false, ...u };
    this.s.usersExtra.push(row);
    this.logActivity("user_added", { email: u.email });
    this.save();
    return row;
  }

  async deleteUser(userId) {
    if (this.s.usersExtra) this.s.usersExtra = this.s.usersExtra.filter((x) => x.id !== userId);
    this.logActivity("user_deleted", { user_id: userId });
    this.save();
  }

  async startStripeCheckout(auction) {
    const u = await this.currentUser();
    const { data, error } = await this.sb.functions.invoke("create-stripe-checkout", {
      body: {
        auction_id: auction.id,
        product_title: auction.product?.title || "Mazadna Auction",
        amount: auction.current_price ?? auction.start_price,
        customer_email: u ? u.email : undefined,
      },
    });
    if (error || !data || !data.ok || !data.url) {
      throw new Error("بوابة الدفع الإلكتروني (Stripe) غير مفعلة حالياً — يمكنك اختيار الدفع عند الاستلام أو التواصل مع الإدارة");
    }
    return data.url;
  }

  async verifyStripeSession(sessionId) {
    const { data, error } = await this.sb.functions.invoke("verify-stripe-payment", {
      body: { session_id: sessionId },
    });
    if (error || !data || !data.paid) return false;
    return data;
  }

  async confirmOrderPayment(auctionId, { payment_method, city, address }) {
    const a = this.s.auctions.find((x) => x.id === auctionId);
    if (!a) throw new Error("المزاد مش موجود");
    a.payment_status = "paid";
    a.payment_method = payment_method || "card";
    a.shipping_status = "preparing";
    a.paid_at = new Date().toISOString();
    if (this.s.user) {
      if (city) this.s.user.city = city;
      if (address) this.s.user.address = address;
    }
    this.logActivity("payment_confirmed", { auction_id: auctionId, amount: a.current_price || a.start_price });
    this.save();
    this.emit(auctionId);
    return a;
  }

  async listOrders() {
    return this.s.auctions
      .filter((a) => a.status === "closed" && a.reserve_met !== false && (a.bid_count || 0) > 0)
      .map((a) => ({
        ...a,
        product: this.s.products.find((p) => p.id === a.product_id),
        winner: this.s.user ? { id: this.s.user.id, display_name: this.s.user.name, email: this.s.user.email, phone: this.s.user.phone || "", city: this.s.user.city || "", address: this.s.user.address || "" } : null,
      }));
  }

  async updateOrderShipping(auctionId, patch) {
    const a = this.s.auctions.find((x) => x.id === auctionId);
    if (!a) throw new Error("الطلب مش موجود");
    Object.assign(a, patch);
    if (patch.shipping_status === "shipped" && !a.shipped_at) a.shipped_at = new Date().toISOString();
    if (patch.shipping_status === "delivered" && !a.delivered_at) a.delivered_at = new Date().toISOString();
    this.logActivity("order_shipping_updated", { auction_id: auctionId, shipping_status: patch.shipping_status });
    this.save();
    this.emit(auctionId);
  }

  async addUser(u) {
    const id = crypto.randomUUID ? crypto.randomUUID() : undefined;
    const row = { id, email: u.email, display_name: u.display_name, country_code: u.country_code || "+20", phone: u.phone || null, carrier_type: u.carrier_type || "mobile", carrier_name: u.carrier_name || null, city: u.city || null, address: u.address || null, phone_verified: !!u.phone_verified, is_blocked: false };
    const { data, error } = await this.sb.from("profiles").insert(row).select("*").single();
    if (error) throw new Error(error.message);
    this.logActivity("user_added", { email: u.email }).catch(() => {});
    return data;
  }

  async deleteUser(userId) {
    const { error } = await this.sb.from("profiles").delete().eq("id", userId);
    if (error) throw new Error(error.message);
    this.logActivity("user_deleted", { user_id: userId }).catch(() => {});
  }

  async startStripeCheckout(auction) {
    const u = await this.currentUser();
    const { data, error } = await this.sb.functions.invoke("create-stripe-checkout", {
      body: {
        auction_id: auction.id,
        product_title: auction.product?.title || "Mazadna Auction",
        amount: auction.current_price ?? auction.start_price,
        customer_email: u ? u.email : undefined,
      },
    });
    if (error || !data || !data.ok || !data.url) {
      throw new Error("بوابة الدفع الإلكتروني (Stripe) غير مفعلة حالياً — يمكنك اختيار الدفع عند الاستلام أو التواصل مع الإدارة");
    }
    return data.url;
  }

  async verifyStripeSession(sessionId) {
    const { data, error } = await this.sb.functions.invoke("verify-stripe-payment", {
      body: { session_id: sessionId },
    });
    if (error || !data || !data.paid) return false;
    return data;
  }

  async confirmOrderPayment(auctionId, { payment_method, city, address }) {
    const { data, error } = await this.sb.rpc("confirm_order_payment", {
      p_auction_id: auctionId,
      p_payment_method: payment_method || "card",
      p_city: city || null,
      p_address: address || null,
    });
    if (error) throw new Error(error.message);
    this.logActivity("payment_confirmed", { auction_id: auctionId }).catch(() => {});
    if (data) this.sb.functions.invoke("notify-auction-winner", { body: data }).catch(() => {});
    return data;
  }

  async listOrders() {
    const { data, error } = await this.sb
      .from("auctions")
      .select("*, product:products(*), winner:profiles!auctions_winner_id_fkey(id, display_name, email, phone, city, address)")
      .eq("status", "closed")
      .not("winner_id", "is", null)
      .order("ends_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async updateOrderShipping(auctionId, patch) {
    const next = { ...patch };
    if (patch.shipping_status === "shipped" && !patch.shipped_at) next.shipped_at = new Date().toISOString();
    if (patch.shipping_status === "delivered" && !patch.delivered_at) next.delivered_at = new Date().toISOString();
    const { error } = await this.sb.from("auctions").update(next).eq("id", auctionId);
    if (error) throw new Error(error.message);
    this.logActivity("order_shipping_updated", { auction_id: auctionId, shipping_status: patch.shipping_status }).catch(() => {});
  }

  async updateUserFlags(userId, patch) {
    const { error } = await this.sb.from("profiles").update(patch).eq("id", userId);
    if (error) throw new Error(error.message);
    this.logActivity("user_updated", { user_id: userId, ...patch }).catch(() => {});
  }

  async signOut() { await this.sb.auth.signOut(); this.user = null; }

  async currentUser() {
    if (this.user) return this.user;
    const { data } = await this.sb.auth.getUser();
    if (!data.user) return null;
    this.user = data.user;
    try {
      const { data: prof } = await this.sb.from("profiles").select("display_name").eq("id", data.user.id).single();
      if (prof && prof.display_name) this.user.name = prof.display_name;
    } catch (_) {}
    return this.user;
  }

  async myProfile() {
    const u = await this.currentUser();
    if (!u) return null;
    const { data } = await this.sb.from("profiles").select("*").eq("id", u.id).single();
    return data || { id: u.id, email: u.email, display_name: u.name || u.email.split("@")[0] };
  }

  async updateMyProfile(patch) {
    const u = await this.currentUser();
    if (!u) throw new Error("سجل دخولك الأول");
    const { error } = await this.sb.from("profiles").update(patch).eq("id", u.id);
    if (error) throw new Error(error.message);
    if (patch.display_name) this.user.name = patch.display_name;
    return this.myProfile();
  }

  async myBidsAndOrders() {
    const u = await this.currentUser();
    if (!u) return { bids: [], orders: [] };
    const [bRes, oRes] = await Promise.all([
      this.sb.from("bids").select("*, auction:auctions(*, product:products(*))").eq("bidder_id", u.id).order("created_at", { ascending: false }).limit(100),
      this.sb.from("auctions").select("*, product:products(*)").eq("winner_id", u.id).eq("status", "closed").order("ends_at", { ascending: false }).limit(100),
    ]);
    return { bids: bRes.data || [], orders: oRes.data || [] };
  }

  async updateProfileName(name) {
    const u = await this.currentUser();
    if (!u) throw new Error("سجل دخولك الأول");
    const clean = String(name || "").trim();
    if (!clean) throw new Error("اكتب اسم صحيح");
    const { error } = await this.sb.from("profiles").update({ display_name: clean }).eq("id", u.id);
    if (error) throw new Error(error.message);
    this.user.name = clean;
    return this.user;
  }

  async isAdmin() {
    const u = await this.currentUser();
    if (!u) return false;
    const email = (u.email || "").toLowerCase();
    if (CONFIG.ADMIN_EMAILS.some((e) => e.toLowerCase() === email)) return true;
    const { data } = await this.sb.from("profiles").select("is_admin").eq("id", u.id).single();
    return !!(data && data.is_admin);
  }

  async adminStats() {
    const [a, b, u, p] = await Promise.all([
      this.sb.from("auctions").select("id", { count: "exact", head: true }),
      this.sb.from("bids").select("id", { count: "exact", head: true }),
      this.sb.from("profiles").select("id", { count: "exact", head: true }),
      this.sb.from("products").select("id", { count: "exact", head: true }),
    ]);
    const { data: open } = await this.sb.from("auctions").select("id, starts_at, ends_at, status").eq("status", "open");
    const live = (open || []).filter((x) => auctionState(x) === "live").length;
    return { auctions: a.count || 0, live, bids: b.count || 0, products: p.count || 0, users: u.count || 0 };
  }

  async listProducts() {
    const { data, error } = await this.sb.from("products").select("*").order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const list = data || [];
    try {
      const { data: reserves } = await this.sb.from("product_reserves").select("product_id, reserve_price");
      if (reserves && reserves.length) {
        const map = new Map(reserves.map((r) => [r.product_id, r.reserve_price]));
        list.forEach((p) => { p.reserve_price = map.has(p.id) ? map.get(p.id) : null; });
      }
    } catch (_) {}
    return list;
  }

  async addProduct(p) {
    const u = await this.currentUser();
    const { reserve_price, ...pubProduct } = p;
    const { data, error } = await this.sb.from("products").insert({ ...pubProduct, created_by: u.id }).select("id").single();
    if (error) throw new Error(error.message);
    if (reserve_price != null && Number(reserve_price) > 0) {
      await this.sb.from("product_reserves").upsert({ product_id: data.id, reserve_price: Number(reserve_price) }).catch?.(() => {});
    }
    this.logActivity("product_added", { title: p.title }).catch(() => {});
    return data.id;
  }

  async updateProduct(id, patch) {
    const { reserve_price, ...pubPatch } = patch;
    const { error } = await this.sb.from("products").update(pubPatch).eq("id", id);
    if (error) throw new Error(error.message);
    if (reserve_price !== undefined) {
      if (reserve_price != null && Number(reserve_price) > 0) {
        await this.sb.from("product_reserves").upsert({ product_id: id, reserve_price: Number(reserve_price), updated_at: new Date().toISOString() });
      } else {
        await this.sb.from("product_reserves").delete().eq("id", id).catch?.(() => {});
        await this.sb.from("product_reserves").delete().eq("product_id", id);
      }
    }
    this.logActivity("product_updated", { title: patch.title || id }).catch(() => {});
  }

  async deleteProduct(id) {
    const { error } = await this.sb.from("products").delete().eq("id", id);
    if (error) throw new Error(error.message);
    this.logActivity("product_deleted", { product_id: id }).catch(() => {});
  }

  async uploadProductImage(file) {
    const { dataUrl, blob } = await compressImage(file);
    try {
      const ext = blob.type === "image/webp" ? "webp" : "jpg";
      const filePath = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await this.sb.storage.from("product-images").upload(filePath, blob, {
        contentType: blob.type,
        upsert: false,
      });
      if (!error) {
        const { data } = this.sb.storage.from("product-images").getPublicUrl(filePath);
        if (data && data.publicUrl) return data.publicUrl;
      }
    } catch (_) {}
    return dataUrl;
  }

  async createAuction(a) {
    const { data, error } = await this.sb.from("auctions").insert(a).select("id").single();
    if (error) throw new Error(error.message);
    this.logActivity("auction_created", { auction_id: data.id }).catch(() => {});
    return data.id;
  }

  async updateAuction(id, patch) {
    const { error } = await this.sb.from("auctions").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
    this.logActivity("auction_updated", { auction_id: id }).catch(() => {});
  }

  async deleteAuction(id) {
    const { error } = await this.sb.from("auctions").delete().eq("id", id);
    if (error) throw new Error(error.message);
    this.logActivity("auction_deleted", { auction_id: id }).catch(() => {});
  }

  async listNotifications() {
    if (!this.s.user) return [];
    return (this.s.notifications || []).slice(0, 30);
  }

  async markNotificationsRead() {
    if (this.s.notifications) this.s.notifications.forEach((n) => { n.is_read = true; });
    this.save();
  }

  subscribeNotifications(_cb) { return () => {}; }

  async listNotifications() {
    const u = await this.currentUser();
    if (!u) return [];
    const { data } = await this.sb
      .from("notifications")
      .select("*")
      .eq("user_id", u.id)
      .order("id", { ascending: false })
      .limit(30);
    return data || [];
  }

  async markNotificationsRead() {
    const u = await this.currentUser();
    if (!u) return;
    await this.sb.from("notifications").update({ is_read: true }).eq("user_id", u.id).eq("is_read", false);
  }

  subscribeNotifications(cb) {
    const ch = this.sb.channel("my-notifs-" + Math.random().toString(36).slice(2, 7))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, cb)
      .subscribe();
    return () => { this.sb.removeChannel(ch); };
  }

  async finalizeExpiredAuction(id) {
    const a = this.s.auctions.find((x) => x.id === id);
    if (!a || a.status !== "open" || new Date(a.ends_at).getTime() > Date.now()) return null;
    return this.closeAuction(id);
  }

  async listNotifications() {
    if (!this.s.user) return [];
    return (this.s.notifications || []).slice(0, 30);
  }

  async markNotificationsRead() {
    if (this.s.notifications) this.s.notifications.forEach((n) => { n.is_read = true; });
    this.save();
  }

  subscribeNotifications(_cb) { return () => {}; }

  async listNotifications() {
    const u = await this.currentUser();
    if (!u) return [];
    const { data } = await this.sb
      .from("notifications")
      .select("*")
      .eq("user_id", u.id)
      .order("id", { ascending: false })
      .limit(30);
    return data || [];
  }

  async markNotificationsRead() {
    const u = await this.currentUser();
    if (!u) return;
    await this.sb.from("notifications").update({ is_read: true }).eq("user_id", u.id).eq("is_read", false);
  }

  subscribeNotifications(cb) {
    const ch = this.sb.channel("my-notifs-" + Math.random().toString(36).slice(2, 7))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, cb)
      .subscribe();
    return () => { this.sb.removeChannel(ch); };
  }

  async finalizeExpiredAuction(id) {
    try {
      const { data } = await this.sb.rpc("finalize_expired_auction", { p_auction_id: id });
      return data;
    } catch (_) { return null; }
  }

  async closeAuction(id) {
    const { data, error } = await this.sb.rpc("close_auction", { p_auction_id: id });
    if (error) throw new Error(error.message);
    this.logActivity("auction_closed", { auction_id: id, reserve_met: data?.reserve_met }).catch(() => {});
    // محاولة إرسال إيميل الفائز والمالك عبر Edge Function إن كانت مفعلة
    if (data) {
      this.sb.functions.invoke("notify-auction-winner", { body: data }).catch(() => {});
    }
    return data;
  }
}

/* ==================== التهيئة ==================== */

let dbPromise = null;

export function getDB() {
  if (!dbPromise) {
    dbPromise = (async () => {
      if (!isSupabaseConfigured()) return new DemoDB();
      const { createClient } = await import(SUPABASE_CDN);
      const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
      return new LiveDB(sb);
    })();
  }
  return dbPromise;
}
