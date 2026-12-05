"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import * as XLSX from "xlsx";
import {
  Download,
  Upload,
  FileSpreadsheet,
  Printer,
  Trash2,
  Pencil,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createAdminProductAction,
  updateAdminProductAction,
  deleteAdminProductAction,
  bulkCreateAdminProductsAction,
  bulkDeleteAdminProductsAction,
  type BulkProductInput,
} from "@/app/actions/admin";

export interface AdminProductRow {
  id: string;
  product_code: number;
  title: string;
  category: string;
  condition: string;
  description: string;
  image_url: string;
  images: string[];
  created_at: string;
}

interface AdminProductsManagerProps {
  locale: string;
  products: AdminProductRow[];
}

export function AdminProductsManager({ locale, products }: AdminProductsManagerProps) {
  const isAr = locale === "ar";
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filters, sort & pagination
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [conditionFilter, setConditionFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title" | "code">("newest");
  const [pageSize, setPageSize] = useState<number | "all">(25);
  const [page, setPage] = useState(1);

  // Selection & editing
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingProduct, setEditingProduct] = useState<AdminProductRow | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
        if (conditionFilter !== "all" && p.condition !== conditionFilter) return false;
        if (q) {
          const matchTitle = p.title.toLowerCase().includes(q);
          const matchCode = String(p.product_code).includes(q);
          if (!matchTitle && !matchCode) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "newest") {
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
        if (sortBy === "oldest") {
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }
        if (sortBy === "title") {
          return a.title.localeCompare(b.title, isAr ? "ar" : "en");
        }
        return a.product_code - b.product_code;
      });
  }, [products, search, categoryFilter, conditionFilter, sortBy, isAr]);

  const totalPages = pageSize === "all" ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    if (pageSize === "all") return filtered;
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, pageSize, safePage]);

  const allOnPageSelected =
    paginated.length > 0 && paginated.every((p) => selectedIds.includes(p.id));

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      const pageSet = new Set(paginated.map((p) => p.id));
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...paginated.map((p) => p.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const downloadTemplate = () => {
    const templateRows = [
      {
        title: "iPhone 15 Pro Max",
        category: "إلكترونيات",
        condition: "new",
        description: "256GB Natural Titanium",
        image_1: "https://example.com/img1.jpg",
        image_2: "https://example.com/img2.jpg",
        image_3: "",
        image_4: "",
        image_5: "",
        image_6: "",
        start_price: 45000,
        ends_at: "2026-12-31T23:59:00",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(templateRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ProductsTemplate");
    XLSX.writeFile(wb, "mazadna-products-template.xlsx");
  };

  const exportToExcel = (onlySelected: boolean) => {
    const source = onlySelected
      ? products.filter((p) => selectedIds.includes(p.id))
      : filtered;
    if (!source.length) {
      setFeedback(isAr ? "لا توجد منتجات للتصدير" : "No products to export");
      return;
    }
    const rows = source.map((p) => {
      const imgs = Array.isArray(p.images) && p.images.length ? p.images : p.image_url ? [p.image_url] : [];
      return {
        product_code: p.product_code,
        title: p.title,
        category: p.category,
        condition: p.condition,
        description: p.description,
        image_1: imgs[0] ?? "",
        image_2: imgs[1] ?? "",
        image_3: imgs[2] ?? "",
        image_4: imgs[3] ?? "",
        image_5: imgs[4] ?? "",
        image_6: imgs[5] ?? "",
        created_at: p.created_at,
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Products");
    XLSX.writeFile(wb, `mazadna-products-${Date.now()}.xlsx`);
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        setFeedback(isAr ? "ملف الإكسيل فارغ" : "Excel file is empty");
        return;
      }
      const firstSheet = wb.Sheets[firstSheetName];
      if (!firstSheet) {
        setFeedback(isAr ? "ملف الإكسيل فارغ" : "Excel file is empty");
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

      const items: BulkProductInput[] = rawRows.map((r) => ({
        title: String(r.title ?? ""),
        category: String(r.category ?? "عام"),
        condition: String(r.condition ?? "used"),
        description: String(r.description ?? ""),
        images: [r.image_1, r.image_2, r.image_3, r.image_4, r.image_5, r.image_6]
          .map((v) => (v ? String(v).trim() : ""))
          .filter(Boolean),
        start_price: r.start_price !== undefined && r.start_price !== "" ? Number(r.start_price) : null,
        ends_at: r.ends_at ? String(r.ends_at) : null,
      }));

      startTransition(async () => {
        const res = await bulkCreateAdminProductsAction(items);
        if (res?.error) {
          setFeedback(res.error);
        } else {
          setFeedback(
            isAr
              ? `تم استيراد ${res.count ?? items.length} منتج بنجاح`
              : `Imported ${res.count ?? items.length} products`,
          );
        }
      });
    } catch {
      setFeedback(isAr ? "تعذر قراءة ملف الإكسيل" : "Failed to parse Excel file");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handlePrintSelected = () => {
    const selected = products.filter((p) => selectedIds.includes(p.id));
    if (!selected.length) return;

    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) return;

    const rowsHtml = selected
      .map((p) => {
        const imgs = Array.isArray(p.images) && p.images.length ? p.images : p.image_url ? [p.image_url] : [];
        return `
          <tr>
            <td>#${p.product_code}</td>
            <td><strong>${p.title}</strong></td>
            <td>${p.category}</td>
            <td>${p.condition}</td>
            <td>${p.description || "-"}</td>
            <td>${imgs.length} ${isAr ? "صور" : "images"}</td>
          </tr>
        `;
      })
      .join("");

    win.document.write(`
      <html dir="${isAr ? "rtl" : "ltr"}">
        <head>
          <title>${isAr ? "طباعة المنتجات المحددة" : "Print Selected Products"}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; }
            h1 { font-size: 18px; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; font-size: 13px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: start; }
            th { background: #f5f5f5; }
          </style>
        </head>
        <body>
          <h1>${isAr ? "قائمة المنتجات المحددة - مزادنا" : "Mazadna Selected Products"} (${selected.length})</h1>
          <table>
            <thead>
              <tr>
                <th>${isAr ? "الكود" : "Code"}</th>
                <th>${isAr ? "الاسم" : "Title"}</th>
                <th>${isAr ? "التصنيف" : "Category"}</th>
                <th>${isAr ? "الحالة" : "Condition"}</th>
                <th>${isAr ? "الوصف" : "Description"}</th>
                <th>${isAr ? "الصور" : "Images"}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <script>window.onload = () => { window.print(); }</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const handleBulkDelete = () => {
    if (!selectedIds.length) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await bulkDeleteAdminProductsAction(selectedIds);
      if (res?.error) {
        setFeedback(res.error);
      } else {
        setSelectedIds([]);
        setFeedback(isAr ? "تم حذف المنتجات المحددة" : "Selected products deleted");
      }
    });
  };

  const handleCreateProduct = (formData: FormData) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await createAdminProductAction(formData);
      if (res?.error) {
        setFeedback(res.error);
      } else {
        setShowAddForm(false);
        setFeedback(isAr ? "تمت إضافة المنتج بنجاح" : "Product created");
      }
    });
  };

  const handleUpdateProduct = (formData: FormData) => {
    if (!editingProduct) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateAdminProductAction(editingProduct.id, formData);
      if (res?.error) {
        setFeedback(res.error);
      } else {
        setEditingProduct(null);
        setFeedback(isAr ? "تم تحديث المنتج بنجاح" : "Product updated");
      }
    });
  };

  const handleDeleteSingle = (id: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteAdminProductAction(id);
      if (res?.error) setFeedback(res.error);
      else setSelectedIds((prev) => prev.filter((item) => item !== id));
    });
  };

  return (
    <div className="space-y-4">
      {/* Toolbar: Excel + Add */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => { setEditingProduct(null); setShowAddForm((v) => !v); }}>
            <Plus className="me-1.5 h-4 w-4" />
            {isAr ? "إضافة منتج" : "Add Product"}
          </Button>
          <Button type="button" variant="outline" onClick={downloadTemplate}>
            <FileSpreadsheet className="me-1.5 h-4 w-4" />
            {isAr ? "تحميل قالب الإكسيل" : "Download Template"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="me-1.5 h-4 w-4" />
            {isAr ? "استيراد إكسيل (Bulk)" : "Import Excel"}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleImportExcel}
          />
          <Button type="button" variant="outline" onClick={() => exportToExcel(false)}>
            <Download className="me-1.5 h-4 w-4" />
            {isAr ? "تصدير إكسيل" : "Export Excel"}
          </Button>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5">
            <span className="text-xs font-semibold">
              {isAr ? `محدد: ${selectedIds.length}` : `Selected: ${selectedIds.length}`}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={handlePrintSelected}>
              <Printer className="me-1 h-3.5 w-3.5" />
              {isAr ? "طباعة" : "Print"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => exportToExcel(true)}>
              <Download className="me-1 h-3.5 w-3.5" />
              {isAr ? "تصدير المحدد" : "Export"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={isPending}
              onClick={handleBulkDelete}
            >
              <Trash2 className="me-1 h-3.5 w-3.5" />
              {isAr ? "حذف المحدد" : "Delete"}
            </Button>
          </div>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg border border-border bg-surface px-4 py-2 text-sm">
          {feedback}
        </div>
      )}

      {/* Add / Edit Form */}
      {(showAddForm || editingProduct) && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              {editingProduct
                ? isAr
                  ? `تعديل المنتج #${editingProduct.product_code}`
                  : `Edit Product #${editingProduct.product_code}`
                : isAr
                  ? "إضافة منتج / مزاد جديد (6 صور)"
                  : "Add New Product / Auction (6 Images)"}
            </CardTitle>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setEditingProduct(null);
              }}
              className="rounded p-1 text-ink-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent>
            <form
              key={editingProduct?.id ?? "new-product"}
              action={editingProduct ? handleUpdateProduct : handleCreateProduct}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <Input
                name="title"
                required
                defaultValue={editingProduct?.title ?? ""}
                placeholder={isAr ? "اسم المنتج *" : "Product title *"}
              />
              <Input
                name="category"
                defaultValue={editingProduct?.category ?? "عام"}
                placeholder={isAr ? "التصنيف" : "Category"}
              />
              <select
                name="condition"
                defaultValue={editingProduct?.condition ?? "used"}
                className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
              >
                <option value="new">{isAr ? "جديد" : "New"}</option>
                <option value="used">{isAr ? "مستعمل" : "Used"}</option>
                <option value="refurbished">{isAr ? "مجدد" : "Refurbished"}</option>
              </select>

              {[1, 2, 3, 4, 5, 6].map((num) => (
                <Input
                  key={num}
                  name={`image_${num}`}
                  defaultValue={editingProduct?.images?.[num - 1] ?? (num === 1 ? editingProduct?.image_url ?? "" : "")}
                  placeholder={isAr ? `رابط صورة ${num}` : `Image URL ${num}`}
                />
              ))}

              {!editingProduct && (
                <>
                  <Input
                    name="start_price"
                    type="number"
                    min="0"
                    placeholder={isAr ? "سعر بداية المزاد (اختياري)" : "Auction start price"}
                  />
                  <Input name="ends_at" type="datetime-local" />
                </>
              )}

              <Input
                name="description"
                defaultValue={editingProduct?.description ?? ""}
                className="md:col-span-2"
                placeholder={isAr ? "وصف المنتج" : "Description"}
              />
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? isAr
                    ? "جاري الحفظ..."
                    : "Saving..."
                  : editingProduct
                    ? isAr
                      ? "حفظ التعديلات"
                      : "Save Changes"
                    : isAr
                      ? "إضافة المنتج"
                      : "Create Product"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters & Sort */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 pt-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-ink-muted" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="ps-9"
              placeholder={isAr ? "بحث بالاسم أو كود المنتج..." : "Search title or code..."}
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value="all">{isAr ? "كل التصنيفات" : "All Categories"}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={conditionFilter}
            onChange={(e) => {
              setConditionFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value="all">{isAr ? "كل الحالات" : "All Conditions"}</option>
            <option value="new">{isAr ? "جديد" : "New"}</option>
            <option value="used">{isAr ? "مستعمل" : "Used"}</option>
            <option value="refurbished">{isAr ? "مجدد" : "Refurbished"}</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value="newest">{isAr ? "الأحدث" : "Newest"}</option>
            <option value="oldest">{isAr ? "الأقدم" : "Oldest"}</option>
            <option value="title">{isAr ? "الاسم (أ-ي)" : "Title (A-Z)"}</option>
            <option value="code">{isAr ? "الكود" : "Code"}</option>
          </select>

          <select
            value={pageSize}
            onChange={(e) => {
              const val = e.target.value;
              setPageSize(val === "all" ? "all" : Number(val));
              setPage(1);
            }}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value="all">{isAr ? "الكل" : "All"}</option>
          </select>
        </CardContent>
      </Card>

      {/* Products Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>
            {isAr ? `المنتجات (${filtered.length})` : `Products (${filtered.length})`}
          </CardTitle>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={allOnPageSelected}
              onChange={toggleSelectAll}
              className="h-4 w-4 rounded border-border"
            />
            {isAr ? "تحديد الصفحة" : "Select Page"}
          </label>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {!paginated.length ? (
            <p className="py-4 text-ink-muted">
              {isAr ? "لا توجد منتجات مطابقة" : "No matching products"}
            </p>
          ) : (
            paginated.map((p) => {
              const imgs =
                Array.isArray(p.images) && p.images.length
                  ? p.images
                  : p.image_url
                    ? [p.image_url]
                    : [];
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={() => toggleSelect(p.id)}
                      className="h-4 w-4 rounded border-border"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-ink-muted">
                          #{p.product_code}
                        </span>
                        <span className="font-semibold">{p.title}</span>
                        <Badge variant="secondary">{p.category}</Badge>
                        <Badge variant="secondary">{p.condition}</Badge>
                        <span className="text-xs text-ink-muted">
                          ({imgs.length} {isAr ? "صور" : "imgs"})
                        </span>
                      </div>
                      {p.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-ink-muted">
                          {p.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddForm(false);
                        setEditingProduct(p);
                      }}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-ink-muted hover:bg-surface hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {isAr ? "تعديل" : "Edit"}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeleteSingle(p.id)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isAr ? "حذف" : "Delete"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Pagination Controls */}
      {pageSize !== "all" && totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-ink-muted">
            {isAr
              ? `صفحة ${safePage} من ${totalPages}`
              : `Page ${safePage} of ${totalPages}`}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
