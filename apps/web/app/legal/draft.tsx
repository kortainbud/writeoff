import Link from "next/link";
import { CONTACT } from "@/lib/site";

/** How to reach us: the support email once there is one (lib/site.ts), the help page until then. */
export function Contact() {
  return CONTACT.support ? <a href={`mailto:${CONTACT.support}`}>{CONTACT.support}</a> : <Link href="/help#contact">our help page</Link>;
}
