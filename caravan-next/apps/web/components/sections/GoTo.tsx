'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Old screen addresses (/events?topics=…, /market?item=…) land on their section of the one page. Their parameters are
 * renamed into the section's namespace (prefix) so shared and saved links keep their filters.
 */
export function GoTo({ section, prefix = '' }: { section: string; prefix?: string }) {
  const router = useRouter();
  useEffect(() => {
    const out = new URLSearchParams();
    new URLSearchParams(location.search).forEach((v, k) => out.set(prefix + k, v));
    const qs = out.toString();
    router.replace(`/chat/${qs ? `?${qs}` : ''}#${section}`);
  }, [router, section, prefix]);
  return null;
}
