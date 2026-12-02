"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Key hint chip, same markup as the reference site's buttons (letter drawn from data-key). */
export function K({ k }: { k: string }) {
  return (
    <kbd
      data-key={k}
      aria-hidden
      className="-my-1 -mr-2 grid size-6 place-items-center rounded-md border-[0.5px] border-current/30 bg-current/6 font-sans text-sm font-medium leading-none opacity-80 before:content-[attr(data-key)] max-sm:hidden"
    />
  );
}

/** Single-key shortcuts for the landing page's buttons. Ignored while typing or with modifiers. */
export function LandingKeys({ map }: { map: Record<string, string> }) {
  const router = useRouter();
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const to = map[e.key.toUpperCase()];
      if (!to) return;
      e.preventDefault();
      if (to.startsWith("#")) document.querySelector(to)?.scrollIntoView({ behavior: "smooth" });
      else router.push(to);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [map, router]);
  return null;
}
