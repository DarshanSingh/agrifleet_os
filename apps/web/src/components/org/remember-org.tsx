"use client";

import { useEffect } from "react";
import { rememberOrgAction } from "@/app/actions/organizations";

/**
 * Remembers the business the user is looking at, so "/" reopens it.
 * Runs after the page is actually shown (not on link prefetch or a cached
 * client navigation, which the proxy couldn't tell apart).
 */
export function RememberOrg({ slug }: { slug: string }) {
  useEffect(() => {
    void rememberOrgAction(slug);
  }, [slug]);
  return null;
}
