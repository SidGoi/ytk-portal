"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface FloatingMenuPortalProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  children: React.ReactNode;
  minWidth?: number;
  maxWidth?: number;
  matchAnchorWidth?: boolean;
  estimatedHeight?: number;
  className?: string;
}

interface MenuPosition {
  position: "fixed" | "absolute";
  top: number;
  left: number;
  width?: number;
  minWidth: number;
  maxWidth: number;
  portalTarget: HTMLElement;
}

export function FloatingMenuPortal({
  open,
  anchorRef,
  onClose,
  children,
  minWidth = 210,
  maxWidth = 380,
  matchAnchorWidth = true,
  estimatedHeight = 260,
  className = "",
}: FloatingMenuPortalProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<MenuPosition | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current || typeof window === "undefined") {
      return;
    }

    const updatePosition = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;

      const anchorRect = anchor.getBoundingClientRect();
      const dialogEl = anchor.closest('[data-slot="dialog-content"]') as HTMLElement | null;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 8;

      const effectiveMaxWidth = Math.min(maxWidth, vw - pad * 2);
      const effectiveMinWidth = Math.min(
        Math.max(minWidth, matchAnchorWidth ? anchorRect.width : minWidth),
        effectiveMaxWidth
      );
      const targetWidth = matchAnchorWidth
        ? Math.min(Math.max(anchorRect.width, effectiveMinWidth), effectiveMaxWidth)
        : effectiveMinWidth;

      const measuredHeight = menuRef.current?.offsetHeight || estimatedHeight;
      const spaceBelow = vh - anchorRect.bottom - pad;
      const spaceAbove = anchorRect.top - pad;
      const openAbove = spaceBelow < Math.min(measuredHeight, 220) && spaceAbove > spaceBelow;

      if (dialogEl) {
        const dialogRect = dialogEl.getBoundingClientRect();
        const relTop = openAbove
          ? anchorRect.top - dialogRect.top + dialogEl.scrollTop - measuredHeight - 4
          : anchorRect.bottom - dialogRect.top + dialogEl.scrollTop + 4;
        const maxLeftInDialog = Math.max(pad, dialogRect.width - targetWidth - pad);
        const relLeft = Math.max(
          pad,
          Math.min(anchorRect.left - dialogRect.left, maxLeftInDialog)
        );
        setCoords({
          position: "absolute",
          top: Math.max(pad, relTop),
          left: relLeft,
          width: matchAnchorWidth ? targetWidth : undefined,
          minWidth: effectiveMinWidth,
          maxWidth: effectiveMaxWidth,
          portalTarget: dialogEl,
        });
        return;
      }

      const top = openAbove
        ? Math.max(pad, anchorRect.top - measuredHeight - 4)
        : Math.min(anchorRect.bottom + 4, Math.max(pad, vh - measuredHeight - pad));
      const left = Math.max(pad, Math.min(anchorRect.left, vw - targetWidth - pad));

      setCoords({
        position: "fixed",
        top,
        left,
        width: matchAnchorWidth ? targetWidth : undefined,
        minWidth: effectiveMinWidth,
        maxWidth: effectiveMaxWidth,
        portalTarget: document.body,
      });
    };

    updatePosition();
    const rafId = window.requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, anchorRef, minWidth, maxWidth, matchAnchorWidth, estimatedHeight]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, anchorRef, onClose]);

  if (!open || !coords) return null;

  return createPortal(
    <div
      ref={menuRef}
      style={{
        position: coords.position,
        top: coords.top,
        left: coords.left,
        width: coords.width,
        minWidth: coords.minWidth,
        maxWidth: coords.maxWidth,
      }}
      className={`z-[140] ${className}`}
    >
      {children}
    </div>,
    coords.portalTarget
  );
}
