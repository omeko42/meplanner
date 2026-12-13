'use client';

import { useEffect } from 'react';

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'hidden',
  'submit',
  'button',
  'image',
  'reset',
]);

function isEditableFormControl(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const inputType = (el.getAttribute('type') || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  return el.isContentEditable;
}

/**
 * Lightweight mobile typing ergonomics bridge:
 * - Keeps active form inputs smoothly centered above the virtual keyboard without sudden jumps.
 * - Immediately neutralizes accidental horizontal drift (scrollX) on focus/blur so users never
 *   need to swipe left/right after typing on mobile browsers or WhatsApp/IG in-app webviews.
 */
export function MobileTypingErgonomics() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isMobileLike = () =>
      window.matchMedia(
        '(max-width: 767px), (pointer: coarse) and (max-width: 1180px), (hover: none) and (max-width: 1180px)'
      ).matches;

    let focusTimer: ReturnType<typeof setTimeout> | null = null;
    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    const resetHorizontalDrift = () => {
      if (window.scrollX !== 0) {
        window.scrollTo({ left: 0, top: window.scrollY, behavior: 'auto' });
      }
    };

    const ensureFocusedControlVisible = () => {
      if (!isMobileLike()) return;
      const active = document.activeElement;
      if (!isEditableFormControl(active)) return;

      resetHorizontalDrift();

      const vv = window.visualViewport;
      const visibleHeight = vv ? vv.height : window.innerHeight;
      const visibleTop = vv ? vv.offsetTop : 0;
      const rect = active.getBoundingClientRect();

      const topSafeZone = visibleTop + 72;
      const bottomSafeZone = visibleTop + visibleHeight - 24;

      if (rect.bottom > bottomSafeZone || rect.top < topSafeZone) {
        try {
          active.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'nearest',
          });
        } catch {
          active.scrollIntoView(false);
        }
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (!isMobileLike()) return;
      const target = event.target as Element | null;
      if (!isEditableFormControl(target)) return;

      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
      resetHorizontalDrift();

      if (focusTimer) clearTimeout(focusTimer);
      focusTimer = setTimeout(() => {
        ensureFocusedControlVisible();
      }, 300);
    };

    const handleFocusOut = () => {
      if (!isMobileLike()) return;
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (!isEditableFormControl(document.activeElement)) {
          resetHorizontalDrift();
        }
      }, 150);
    };

    const handleViewportResize = () => {
      if (!isMobileLike()) return;
      if (isEditableFormControl(document.activeElement)) {
        ensureFocusedControlVisible();
      }
    };

    document.addEventListener('focusin', handleFocusIn, { passive: true });
    document.addEventListener('focusout', handleFocusOut, { passive: true });
    window.visualViewport?.addEventListener('resize', handleViewportResize, {
      passive: true,
    });

    return () => {
      if (focusTimer) clearTimeout(focusTimer);
      if (blurTimer) clearTimeout(blurTimer);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      window.visualViewport?.removeEventListener(
        'resize',
        handleViewportResize
      );
    };
  }, []);

  return null;
}
