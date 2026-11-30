"use client";

import { useEffect } from "react";
import { getLang, translateText } from "@/lib/i18n";

const ATTRIBUTES = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE", "NOSCRIPT"]);

function shouldSkip(el: Element | null): boolean {
  for (let node = el; node; node = node.parentElement) {
    if (SKIP_TAGS.has(node.tagName) || node.hasAttribute("data-no-translate")) return true;
  }
  return false;
}

function translateTextNode(node: Text): void {
  const raw = node.nodeValue;
  if (!raw || !/[A-Za-z]/.test(raw)) return;
  const trimmed = raw.replace(/\s+/g, " ").trim();
  if (!trimmed) return;
  const translated = translateText(trimmed, "uk");
  if (!translated || translated === trimmed) return;
  if (shouldSkip(node.parentElement)) return;
  const lead = raw.match(/^\s*/)?.[0] ?? "";
  const tail = raw.match(/\s*$/)?.[0] ?? "";
  node.nodeValue = `${lead}${translated}${tail}`;
}

function translateAttributes(el: Element): void {
  for (const attr of ATTRIBUTES) {
    const value = el.getAttribute(attr);
    if (!value || !/[A-Za-z]/.test(value)) continue;
    const translated = translateText(value.replace(/\s+/g, " ").trim(), "uk");
    if (translated && translated !== value) el.setAttribute(attr, translated);
  }
}

function translateTree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const element = root as Element;
  if (shouldSkip(element)) return;
  translateAttributes(element);
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) translateTextNode(node as Text);
    else translateAttributes(node as Element);
  }
}

/**
 * Translates the rendered UI in place when Ukrainian is selected. It only
 * rewrites text-node values and a few attributes (never adds or removes
 * nodes), which is safe alongside React: when React re-renders a string, the
 * observer sees the change and translates it again.
 */
export function AutoTranslate() {
  useEffect(() => {
    if (getLang() !== "uk") return;
    document.documentElement.lang = "uk";
    translateTree(document.body);
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "characterData") translateTextNode(m.target as Text);
        else if (m.type === "attributes") translateAttributes(m.target as Element);
        else m.addedNodes.forEach((n) => translateTree(n));
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...ATTRIBUTES],
    });
    return () => observer.disconnect();
  }, []);
  return null;
}
