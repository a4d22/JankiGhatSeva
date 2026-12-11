"use client";

import { useEffect, useRef } from "react";

/**
 * While `open` is true, a dialog owns one history entry. Back closes the dialog (it does not leave the app).
 * Closing by a button or by a successful action also removes that entry, so Back afterwards behaves normally.
 */
export function useOverlayBack(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  const owned = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    window.history.pushState({ ...(window.history.state ?? {}), "jgs-overlay": true }, "");
    owned.current = true;

    function onPop() {
      if (!owned.current) return;
      owned.current = false;
      onCloseRef.current();
    }
    window.addEventListener("popstate", onPop);

    return () => {
      window.removeEventListener("popstate", onPop);
      if (owned.current) {
        // Closed from the UI: drop our entry so the next Back goes to the previous screen.
        owned.current = false;
        window.history.back();
      }
    };
  }, [open]);
}
