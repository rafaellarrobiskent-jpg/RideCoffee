"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Edit2, Loader2, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import type { AddOn } from "@/lib/types";

export function BusinessAddOnsClient({
  businessId,
  initialAddOns,
}: {
  businessId: string;
  initialAddOns: AddOn[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [addOns, setAddOns] = useState<AddOn[]>(initialAddOns);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AddOn | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setIsAvailable(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId
        ? `/api/businesses/${businessId}/add-ons/${editingId}`
        : `/api/businesses/${businessId}/add-ons`;
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          is_available: isAvailable,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to save add-on.", "error");
        return;
      }

      if (editingId) {
        setAddOns((prev) => prev.map((a) => (a.id === editingId ? data.addOn : a)));
        showToast("Add-on updated!", "success");
      } else {
        setAddOns((prev) => [...prev, data.addOn]);
        showToast("Add-on created!", "success");
      }
      resetForm();
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(
      `/api/businesses/${businessId}/add-ons/${deleteTarget.id}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Cannot delete add-on.", "error");
    } else {
      setAddOns((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      showToast("Add-on deleted.", "info");
      router.refresh();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="coffee-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#2D211B]">
            {editingId ? "Edit Add-On" : "Add Barista Customization Option"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-[#65432F] underline"
            >
              Cancel editing
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#65432F]">
              Add-On Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Extra Espresso Shot, Oat Milk"
              className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#65432F]">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E4D8CA] px-3.5 py-2 text-sm outline-none focus:border-[#A47756]"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#2D211B]">
          <input
            type="checkbox"
            checked={isAvailable}
            onChange={(e) => setIsAvailable(e.target.checked)}
            className="h-4 w-4 accent-[#65432F]"
          />
          Available for selection
        </label>

        <div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span>{editingId ? "Update Add-On" : "Add Add-On"}</span>
          </button>
        </div>
      </form>

      {addOns.length === 0 ? (
        <div className="coffee-card p-8 text-center text-sm text-[#65432F]">
          No add-ons created yet. Add syrups, extra shots, or milk swaps above.
        </div>
      ) : (
        <div className="coffee-card divide-y divide-[#E4D8CA]">
          {addOns.map((ao) => (
            <div
              key={ao.id}
              className="p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-base font-bold text-[#2D211B]">
                    {ao.name}
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      ao.is_available
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-stone-100 text-stone-700"
                    }`}
                  >
                    {ao.is_available ? "Available" : "Disabled"}
                  </span>
                </div>
                {ao.description && (
                  <p className="mt-0.5 text-xs text-[#65432F]">{ao.description}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(ao.id);
                    setName(ao.name);
                    setDescription(ao.description ?? "");
                    setIsAvailable(ao.is_available);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E4D8CA] px-3 py-1.5 text-xs font-semibold text-[#2D211B] hover:bg-[#F4EFE8]"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(ao)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete add-on "${deleteTarget?.name ?? ""}"?`}
        description="Add-ons linked to products or past orders cannot be deleted—disable them instead."
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
