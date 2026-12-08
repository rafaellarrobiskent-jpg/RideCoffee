"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDownUp, Edit2, Loader2, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import type {
  Ingredient,
  InventoryTransaction,
  InventoryTransactionType,
} from "@/lib/types";

export function BusinessInventoryClient({
  businessId,
  initialIngredients,
  initialTransactions,
}: {
  businessId: string;
  initialIngredients: Ingredient[];
  initialTransactions: InventoryTransaction[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [ingredients, setIngredients] =
    useState<Ingredient[]>(initialIngredients);
  const [transactions, setTransactions] =
    useState<InventoryTransaction[]>(initialTransactions);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("g");
  const [initialStock, setInitialStock] = useState("1000");
  const [reorderLevel, setReorderLevel] = useState("200");
  const [isActive, setIsActive] = useState(true);
  const [savingIng, setSavingIng] = useState(false);

  const [txIngId, setTxIngId] = useState(initialIngredients[0]?.id ?? "");
  const [txType, setTxType] = useState<InventoryTransactionType>("stock_in");
  const [txQty, setTxQty] = useState("500");
  const [txReason, setTxReason] = useState("");
  const [savingTx, setSavingTx] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Ingredient | null>(null);

  const refreshAll = async () => {
    const res = await fetch(`/api/businesses/${businessId}/inventory`);
    const data = await res.json();
    if (res.ok) {
      setIngredients(data.ingredients ?? []);
      setTransactions(data.transactions ?? []);
      if (!txIngId && data.ingredients?.[0]?.id) {
        setTxIngId(data.ingredients[0].id);
      }
    }
  };

  const resetIngForm = () => {
    setEditingId(null);
    setName("");
    setUnit("g");
    setInitialStock("1000");
    setReorderLevel("200");
    setIsActive(true);
  };

  const handleSaveIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingIng(true);
    try {
      if (editingId) {
        const res = await fetch(
          `/api/businesses/${businessId}/inventory/${editingId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: name.trim(),
              unit: unit.trim(),
              reorder_level: Number(reorderLevel),
              is_active: isActive,
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || "Failed to update ingredient.", "error");
          return;
        }
        showToast("Ingredient updated!", "success");
      } else {
        const res = await fetch(`/api/businesses/${businessId}/inventory`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            unit: unit.trim(),
            current_stock: Number(initialStock),
            reorder_level: Number(reorderLevel),
            is_active: isActive,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || "Failed to add ingredient.", "error");
          return;
        }
        showToast("Ingredient added!", "success");
      }

      await refreshAll();
      resetIngForm();
      router.refresh();
    } finally {
      setSavingIng(false);
    }
  };

  const handleRecordTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txIngId) {
      showToast("Select an ingredient first.", "error");
      return;
    }

    const qtyNum = Number(txQty);
    if (!Number.isFinite(qtyNum) || qtyNum === 0) {
      showToast("Enter a non-zero quantity.", "error");
      return;
    }

    setSavingTx(true);
    try {
      const res = await fetch(`/api/businesses/${businessId}/inventory`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transaction",
          ingredient_id: txIngId,
          transaction_type: txType,
          quantity: qtyNum,
          reason: txReason.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Inventory transaction failed.", "error");
        return;
      }
      showToast("Stock updated atomically!", "success");
      setTxReason("");
      await refreshAll();
      router.refresh();
    } finally {
      setSavingTx(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(
      `/api/businesses/${businessId}/inventory/${deleteTarget.id}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Cannot delete ingredient.", "error");
    } else {
      setIngredients((prev) => prev.filter((i) => i.id !== deleteTarget.id));
      showToast("Ingredient deleted.", "info");
      router.refresh();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={handleSaveIngredient} className="coffee-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#2D211B]">
              {editingId ? "Edit Ingredient" : "Add Ingredient"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetIngForm}
                className="text-xs font-semibold text-[#65432F] underline"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#65432F]">
                Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Espresso Roast Beans"
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm outline-none focus:border-[#A47756]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#65432F]">
                Unit *
              </label>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="g, ml, pcs"
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm outline-none focus:border-[#A47756]"
              />
            </div>

            {!editingId && (
              <div>
                <label className="block text-xs font-semibold text-[#65432F]">
                  Initial Stock *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm outline-none focus:border-[#A47756]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#65432F]">
                Low-Stock Threshold *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm outline-none focus:border-[#A47756]"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#2D211B]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-[#65432F]"
            />
            Active ingredient
          </label>

          <div>
            <button
              type="submit"
              disabled={savingIng}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-60"
            >
              {savingIng ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>{editingId ? "Update Ingredient" : "Add Ingredient"}</span>
            </button>
          </div>
        </form>

        <form onSubmit={handleRecordTx} className="coffee-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ArrowDownUp className="h-5 w-5 text-[#A47756]" />
            <h2 className="font-display text-lg font-bold text-[#2D211B]">
              Record Stock Addition / Adjustment
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#65432F]">
                Ingredient *
              </label>
              <select
                value={txIngId}
                onChange={(e) => setTxIngId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm outline-none focus:border-[#A47756]"
              >
                {ingredients.map((ing) => (
                  <option key={ing.id} value={ing.id}>
                    {ing.name} (Current: {ing.current_stock} {ing.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#65432F]">
                Transaction Type *
              </label>
              <select
                value={txType}
                onChange={(e) =>
                  setTxType(e.target.value as InventoryTransactionType)
                }
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm outline-none focus:border-[#A47756]"
              >
                <option value="stock_in">Stock In (+)</option>
                <option value="adjustment">Adjustment (+ or -)</option>
                <option value="stock_out">Manual Stock Out (-)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#65432F]">
                Quantity *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={txQty}
                onChange={(e) => setTxQty(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm outline-none focus:border-[#A47756]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#65432F]">
                Reason
              </label>
              <input
                type="text"
                value={txReason}
                onChange={(e) => setTxReason(e.target.value)}
                placeholder="e.g., Supplier restock or spoilage adjustment"
                className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3 py-2 text-sm outline-none focus:border-[#A47756]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingTx || ingredients.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#65432F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2D211B] disabled:opacity-50"
          >
            {savingTx && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Commit Stock Update</span>
          </button>
        </form>
      </div>

      <div className="coffee-card p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#2D211B]">
          Current Ingredients ({ingredients.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-[#E4D8CA] text-[11px] uppercase text-[#7F6B5D]">
              <tr>
                <th className="pb-2">Ingredient</th>
                <th className="pb-2 text-right">Stock</th>
                <th className="pb-2 text-right">Threshold</th>
                <th className="pb-2 text-center">Status</th>
                <th className="pb-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4D8CA]/60">
              {ingredients.map((ing) => {
                const isLow =
                  Number(ing.current_stock) <= Number(ing.reorder_level);
                return (
                  <tr key={ing.id}>
                    <td className="py-3 font-semibold text-[#2D211B]">
                      {ing.name}
                    </td>
                    <td
                      className={`py-3 text-right font-bold ${
                        isLow ? "text-rose-700" : "text-[#2D211B]"
                      }`}
                    >
                      {ing.current_stock} {ing.unit}
                    </td>
                    <td className="py-3 text-right text-[#65432F]">
                      {ing.reorder_level} {ing.unit}
                    </td>
                    <td className="py-3 text-center">
                      {isLow ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                          <AlertTriangle className="h-3 w-3" /> Low Stock
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          Healthy
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(ing.id);
                          setName(ing.name);
                          setUnit(ing.unit);
                          setReorderLevel(String(ing.reorder_level));
                          setIsActive(ing.is_active);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E4D8CA] px-2.5 py-1 text-xs font-semibold text-[#2D211B] hover:bg-[#F4EFE8]"
                      >
                        <Edit2 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ing)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="coffee-card p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#2D211B]">
          Inventory Transaction History
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-[#E4D8CA] text-[11px] uppercase text-[#7F6B5D]">
              <tr>
                <th className="pb-2">Time</th>
                <th className="pb-2">Ingredient</th>
                <th className="pb-2">Type</th>
                <th className="pb-2 text-right">Quantity</th>
                <th className="pb-2">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4D8CA]/60">
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 text-xs text-[#7F6B5D]">
                    {new Date(tx.created_at).toLocaleString()}
                  </td>
                  <td className="py-2.5 font-semibold text-[#2D211B]">
                    {tx.ingredient?.name ?? "Ingredient"}
                  </td>
                  <td className="py-2.5 capitalize text-xs font-semibold">
                    {tx.transaction_type.replace("_", " ")}
                  </td>
                  <td className="py-2.5 text-right font-mono font-bold">
                    {tx.quantity} {tx.ingredient?.unit ?? ""}
                  </td>
                  <td className="py-2.5 text-xs text-[#65432F]">
                    {tx.reason || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ingredient "${deleteTarget?.name ?? ""}"?`}
        description="Ingredients linked to recipes or transaction logs cannot be deleted—deactivate them instead."
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
