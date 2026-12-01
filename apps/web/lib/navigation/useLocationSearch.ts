"use client";
import { useSyncExternalStore } from "react";
const event = "nexora:location-search";
function subscribe(notify: () => void) {
  let active = true;
  // Native listeners can synchronously cancel feature intents before snapshot notification.
  const pop = () =>
    queueMicrotask(() => {
      if (active) notify();
    });
  window.addEventListener("popstate", pop);
  window.addEventListener(event, notify);
  return () => {
    active = false;
    window.removeEventListener("popstate", pop);
    window.removeEventListener(event, notify);
  };
}
export function notifyLocationSearchChanged() {
  window.dispatchEvent(new Event(event));
}
export function useLocationSearch(initialSearch: string): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => initialSearch,
  );
}
