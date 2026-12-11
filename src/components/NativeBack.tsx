"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";

/**
 * Android app only: the hardware Back button steps back through the screens of the app,
 * and closes the app only from the very first screen. In a browser this does nothing (the browser handles Back).
 */
export function NativeBack() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let handle: { remove: () => Promise<void> } | null = null;
    let cancelled = false;

    App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else {
        void App.exitApp();
      }
    }).then((h) => {
      if (cancelled) void h.remove();
      else handle = h;
    });

    return () => {
      cancelled = true;
      if (handle) void handle.remove();
    };
  }, []);

  return null;
}
