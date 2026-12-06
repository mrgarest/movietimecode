import { ReactNode } from "react";
import { createRoot, Root } from "react-dom/client";
import { setDisabledScroll } from "./page";

// React roots of the open dialogs, keyed by their container.
const roots = new WeakMap<HTMLDivElement, Root>();

export const renderDialog = (
  name: string,
  node: ReactNode,
  callback: (container: HTMLDivElement) => void,
) => {
  const container = document.createElement("div");
  container.className = "mt:flex mt:items-center mt:justify-center mt:fixed mt:inset-0 mt:z-999 mt:bg-[#0000008a] mt:backdrop-blur-[10px] mt:text-foreground mt:**:box-border mt:font-inter mt-scrollbar";
  container.setAttribute("data-mt-dialog", name);
  document.body.appendChild(container);
  setDisabledScroll(true);
  try {
    const root = createRoot(container);
    roots.set(container, root);
    root.render(node);
    callback(container);
  } catch {
    removeDialog(container);
  }
};

// Duration of the closing animation, the same as in content.css
const CLOSE_ANIMATION_MS = 150;

export const removeDialog = (container: HTMLDivElement) => {
  if (!container.isConnected || container.hasAttribute("data-mt-closing")) return;
  // The page scrolls again right away, a dialog opened meanwhile disables it again
  setDisabledScroll(false);
  container.setAttribute("data-mt-closing", "");

  const remove = () => {
    roots.get(container)?.unmount();
    roots.delete(container);
    container.remove();
  };

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) remove();
  else setTimeout(remove, CLOSE_ANIMATION_MS);
};
