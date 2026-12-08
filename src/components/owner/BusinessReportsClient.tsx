"use client";

import React from "react";
import { Download } from "lucide-react";
import { formatCurrency } from "@/lib/domain";
import type { BusinessSalesSummary, Ingredient, Order } from "@/lib/types";

export function BusinessReportsClient({
  businessSlug,
  summary,
  bestSellers,
  orders,
  ingredients,
}: {
  businessSlug: string;
  summary: BusinessSalesSummary;
  bestSellers: Array<{
    product_id: string;
    product_name: string;
    units_sold: number;
    product_revenue: number;
  }>;
  orders: Order[];
  ingredients: Ingredient[];
}) {
  const exportCsv = () => {
    const headers = [
      "Order Number",
      "Status",
      "Payment Status",
      "Subtotal",
      "Discount",
      "Total",
      "Created At",
    ];
    const rows = orders.map((o) => [
      o.order_number,
      o.order_status,
      o.payment_status,
      o.subtotal,
      o.discount_amount,
      o.total_amount,
      o.created_at,
    ]);
    const csv = [headers, ...rows]
      .map((line) =>
        line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${businessSlug}-sales-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="coffee-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#2D211B]">
            Business Financial &amp; Inventory Report
          </h2>
          <p className="text-xs text-[#65432F]">
            Scoped strictly to this business via PostgreSQL RLS and summary views.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D211B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#65432F]"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="coffee-card p-4">
          <p className="text-xs text-[#7F6B5D]">Completed Sales</p>
          <p className="mt-1 font-display text-xl font-bold">
            {formatCurrency(Number(summary.total_sales))}
          </p>
          <p className="mt-0.5 text-[11px] text-[#7F6B5D]">
            Pipeline: {formatCurrency(Number(summary.active_pipeline_order_value ?? 0))}
          </p>
        </div>
        <div className="coffee-card p-4">
          <p className="text-xs text-[#7F6B5D]">Total Orders</p>
          <p className="mt-1 font-display text-xl font-bold">
            {summary.total_orders}
          </p>
        </div>
        <div className="coffee-card p-4">
          <p className="text-xs text-[#7F6B5D]">Completed</p>
          <p className="mt-1 font-display text-xl font-bold text-emerald-700">
            {summary.completed_orders}
          </p>
        </div>
        <div className="coffee-card p-4">
          <p className="text-xs text-[#7F6B5D]">Low-Stock Items</p>
          <p className="mt-1 font-display text-xl font-bold text-rose-700">
            {summary.low_stock_ingredients}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="coffee-card p-6 space-y-3">
          <h3 className="font-display text-lg font-bold text-[#2D211B]">
            Product Revenue Breakdown
          </h3>
          {bestSellers.length === 0 ? (
            <p className="text-xs text-[#65432F]">No product sales yet.</p>
          ) : (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-[#E4D8CA] text-[11px] uppercase text-[#7F6B5D]">
                <tr>
                  <th className="pb-2">Drink</th>
                  <th className="pb-2 text-right">Units</th>
                  <th className="pb-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4D8CA]/60">
                {bestSellers.map((bs) => (
                  <tr key={bs.product_id}>
                    <td className="py-2 font-semibold">{bs.product_name}</td>
                    <td className="py-2 text-right">{bs.units_sold}</td>
                    <td className="py-2 text-right font-bold">
                      {formatCurrency(Number(bs.product_revenue))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="coffee-card p-6 space-y-3">
          <h3 className="font-display text-lg font-bold text-[#2D211B]">
            Ingredient Snapshot
          </h3>
          {ingredients.length === 0 ? (
            <p className="text-xs text-[#65432F]">No ingredients configured yet.</p>
          ) : (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-[#E4D8CA] text-[11px] uppercase text-[#7F6B5D]">
                <tr>
                  <th className="pb-2">Ingredient</th>
                  <th className="pb-2 text-right">Stock</th>
                  <th className="pb-2 text-right">Threshold</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4D8CA]/60">
                {ingredients.map((ing) => (
                  <tr key={ing.id}>
                    <td className="py-2 font-semibold">{ing.name}</td>
                    <td
                      className={`py-2 text-right font-bold ${
                        Number(ing.current_stock) <= Number(ing.reorder_level)
                          ? "text-rose-700"
                          : "text-[#2D211B]"
                      }`}
                    >
                      {ing.current_stock} {ing.unit}
                    </td>
                    <td className="py-2 text-right text-[#65432F]">
                      {ing.reorder_level} {ing.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
