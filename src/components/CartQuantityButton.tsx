"use client";

import React, { useMemo, useState } from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import {
  buildCartItemKey,
  type AddToCartInput,
  useCart,
} from "@/components/CartProvider";

interface CartQtyInputProps {
  value: number;
  min?: number;
  max?: number;
  ariaLabel: string;
  onCommit: (nextQty: number) => void;
  className?: string;
}

/**
 * Ergonomic numeric quantity input that selects on focus and commits valid integers
 * without deleting or jittering while the user is clearing or typing digits.
 */
export function CartQtyInput({
  value,
  min = 1,
  max = 500,
  ariaLabel,
  onCommit,
  className = "",
}: CartQtyInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const displayValue = draft !== null ? draft : String(value);

  const finalizeDraft = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setDraft(null);
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed)) {
      setDraft(null);
      return;
    }
    if (parsed <= 0 && min === 0) {
      onCommit(0);
      setDraft(null);
      return;
    }
    const clamped = Math.max(Math.max(1, min), Math.min(max, parsed));
    onCommit(clamped);
    setDraft(null);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={4}
      aria-label={ariaLabel}
      value={displayValue}
      onFocus={(e) => {
        setDraft(String(value));
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const digitsOnly = e.target.value.replace(/\D/g, "");
        setDraft(digitsOnly);
        if (digitsOnly.length > 0) {
          const parsed = Number.parseInt(digitsOnly, 10);
          if (Number.isFinite(parsed) && parsed >= 1) {
            onCommit(Math.min(max, parsed));
          }
        }
      }}
      onBlur={(e) => finalizeDraft(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          finalizeDraft(e.currentTarget.value);
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
}

interface CartQuantityButtonProps {
  addInput: AddToCartInput;
  addLabel?: string;
  idleClassName?: string;
  className?: string;
}

/**
 * One-click "В корзину" button that morphs directly into an interactive inline
 * `− [N] +` quantity stepper as soon as the item is in the shopping cart.
 */
export function CartQuantityButton({
  addInput,
  addLabel = "В корзину",
  idleClassName = "bg-[#0F172A] text-white hover:bg-[#E11D48]",
  className = "",
}: CartQuantityButtonProps) {
  const { items, addItem, updateQuantity } = useCart();

  const exactKey = useMemo(() => buildCartItemKey(addInput), [addInput]);
  const { activeLine, fallbackLastLine, displayQty } = useMemo(() => {
    const exactMatch = items.find((entry) => entry.key === exactKey);
    const sameItemLines = items.filter(
      (entry) =>
        entry.kind === addInput.kind && entry.itemId === addInput.itemId
    );
    const singleVariantFallback =
      exactMatch ??
      (sameItemLines.length === 1 ? sameItemLines[0] : undefined);
    const qty = exactMatch
      ? exactMatch.quantity
      : sameItemLines.reduce((sum, entry) => sum + entry.quantity, 0);

    return {
      activeLine: singleVariantFallback,
      fallbackLastLine: sameItemLines[sameItemLines.length - 1],
      displayQty: qty,
    };
  }, [items, exactKey, addInput.kind, addInput.itemId]);

  if (displayQty <= 0) {
    return (
      <button
        type="button"
        onClick={() => addItem({ ...addInput, quantity: 1 })}
        className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${idleClassName} ${className}`}
      >
        <ShoppingBag className="h-4 w-4 shrink-0" />
        <span>{addLabel}</span>
      </button>
    );
  }

  const decrementTarget = activeLine ?? fallbackLastLine;
  const maxCap = addInput.maxQty ?? activeLine?.maxQty ?? 500;
  const atMax = displayQty >= maxCap;

  return (
    <div
      role="group"
      aria-label={`Количество в корзине: ${addInput.shortLabel}`}
      className={`flex min-h-[48px] items-center overflow-hidden rounded-xl bg-[#0F766E] text-white shadow-xs ${className}`}
    >
      <button
        type="button"
        onClick={() => {
          if (decrementTarget) {
            updateQuantity(decrementTarget.key, decrementTarget.quantity - 1);
          }
        }}
        aria-label={`Уменьшить количество: ${addInput.shortLabel}`}
        className="inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center transition-colors hover:bg-[#0D9488] active:bg-[#115E59]"
      >
        <Minus className="h-4 w-4" />
      </button>

      {activeLine ? (
        <CartQtyInput
          value={activeLine.quantity}
          min={0}
          max={maxCap}
          ariaLabel={`Количество в корзине для ${addInput.shortLabel}`}
          onCommit={(nextQty) => updateQuantity(activeLine.key, nextQty)}
          className="min-h-[48px] w-full min-w-[36px] flex-1 bg-transparent text-center font-mono-num text-sm font-extrabold text-white focus:bg-white/15 focus:outline-none"
        />
      ) : (
        <span className="min-w-[36px] flex-1 text-center font-mono-num text-sm font-extrabold">
          {displayQty}
        </span>
      )}

      <button
        type="button"
        disabled={atMax}
        onClick={() => {
          if (activeLine) {
            updateQuantity(activeLine.key, activeLine.quantity + 1);
          } else {
            addItem({ ...addInput, quantity: 1 });
          }
        }}
        aria-label={`Увеличить количество: ${addInput.shortLabel}`}
        className="inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center transition-colors hover:bg-[#0D9488] active:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
