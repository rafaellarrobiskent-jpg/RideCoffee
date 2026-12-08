"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import { buildCartKey, canAddCartItemForBusiness } from "@/lib/domain";
import type { CartItem } from "@/lib/types";

const CART_STORAGE_KEY = "sonatcoffee_multitenant_cart_v2";
const CART_EVENT = "sonatcoffee:cart-changed";
const EMPTY_CART: CartItem[] = [];

let cachedRaw: string | null = null;
let cachedItems: CartItem[] = EMPTY_CART;

function readCartSnapshot(): CartItem[] {
  if (typeof window === "undefined") return EMPTY_CART;
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (raw === cachedRaw) return cachedItems;
    cachedRaw = raw;
    if (!raw) {
      cachedItems = EMPTY_CART;
      return cachedItems;
    }
    const parsed = JSON.parse(raw);
    cachedItems = Array.isArray(parsed) ? (parsed as CartItem[]) : EMPTY_CART;
    return cachedItems;
  } catch {
    return EMPTY_CART;
  }
}

function writeCartSnapshot(next: CartItem[]) {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(next);
    cachedRaw = serialized;
    cachedItems = next;
    window.localStorage.setItem(CART_STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(CART_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

function subscribeCart(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(CART_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CART_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

function noopSubscribe() {
  return () => {};
}

interface CartContextValue {
  items: CartItem[];
  activeBusiness: { id: string; name: string; slug: string } | null;
  itemCount: number;
  isHydrated: boolean;
  addItem: (
    item: Omit<CartItem, "cart_key">,
    options?: { replaceDifferentBusiness?: boolean }
  ) => { ok: boolean; conflictBusinessName?: string };
  updateQuantity: (cartKey: string, quantity: number) => void;
  replaceItem: (oldCartKey: string, nextItem: Omit<CartItem, "cart_key">) => void;
  removeItem: (cartKey: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(
    subscribeCart,
    readCartSnapshot,
    () => EMPTY_CART
  );
  const isHydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );

  const addItem = useCallback(
    (
      item: Omit<CartItem, "cart_key">,
      options?: { replaceDifferentBusiness?: boolean }
    ) => {
      const prev = readCartSnapshot();
      const sameBusiness = canAddCartItemForBusiness(prev, item.business_id);

      if (!sameBusiness && !options?.replaceDifferentBusiness) {
        return {
          ok: false,
          conflictBusinessName: prev[0]?.business_name ?? "another coffee shop",
        };
      }

      const baseItems = sameBusiness ? prev : [];
      const cart_key = buildCartKey(item);
      const existing = baseItems.find((p) => p.cart_key === cart_key);
      const next = existing
        ? baseItems.map((p) =>
            p.cart_key === cart_key
              ? { ...p, quantity: Math.min(50, p.quantity + item.quantity) }
              : p
          )
        : [...baseItems, { ...item, cart_key }];

      writeCartSnapshot(next);
      return { ok: true };
    },
    []
  );

  const updateQuantity = useCallback((cartKey: string, quantity: number) => {
    const prev = readCartSnapshot();
    const next =
      quantity <= 0
        ? prev.filter((p) => p.cart_key !== cartKey)
        : prev.map((p) =>
            p.cart_key === cartKey
              ? { ...p, quantity: Math.min(50, quantity) }
              : p
          );
    writeCartSnapshot(next);
  }, []);

  const replaceItem = useCallback(
    (oldCartKey: string, nextItem: Omit<CartItem, "cart_key">) => {
      const prev = readCartSnapshot();
      const nextKey = buildCartKey(nextItem);
      const filtered = prev.filter((p) => p.cart_key !== oldCartKey);
      const existing = filtered.find((p) => p.cart_key === nextKey);
      const next = existing
        ? filtered.map((p) =>
            p.cart_key === nextKey
              ? { ...p, quantity: Math.min(50, p.quantity + nextItem.quantity) }
              : p
          )
        : [...filtered, { ...nextItem, cart_key: nextKey }];
      writeCartSnapshot(next);
    },
    []
  );

  const removeItem = useCallback((cartKey: string) => {
    const prev = readCartSnapshot();
    writeCartSnapshot(prev.filter((p) => p.cart_key !== cartKey));
  }, []);

  const clearCart = useCallback(() => {
    writeCartSnapshot([]);
  }, []);

  const activeBusiness =
    items.length > 0
      ? {
          id: items[0].business_id,
          name: items[0].business_name,
          slug: items[0].business_slug,
        }
      : null;

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        activeBusiness,
        itemCount,
        isHydrated,
        addItem,
        updateQuantity,
        replaceItem,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
