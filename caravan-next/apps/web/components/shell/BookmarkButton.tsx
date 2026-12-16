'use client';
import { motion } from 'framer-motion';
import { Bookmark } from 'lucide-react';
import { useSaved, type SavedItem } from '@/lib/saved';
import { apple, tap } from '../motion/primitives';
import { useToast } from './Toast';

/** 44px bookmark toggle with a spring pop on the shared spring (no bounce, Dec 16, 2026 audit). Announces through the toast and aria-pressed. */
export function BookmarkButton({ item, className = '' }: { item: SavedItem; className?: string }) {
  const { has, toggle } = useSaved(), toast = useToast();
  const on = has(item.kind, item.id);
  return (
    <motion.button type="button" whileTap={tap} aria-pressed={on} aria-label={on ? `Remove ${item.title} from Saved` : `Save ${item.title}`}
      onClick={e => { e.stopPropagation(); const now = toggle(item); toast(now ? 'Saved' : 'Removed from Saved', now ? undefined : { label: 'Undo', run: () => toggle(item) }); }}
      className={`btn-icon ${on ? 'text-brand hover:text-brand-hover' : ''} ${className}`}>
      <motion.span key={on ? 'on' : 'off'} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={apple} className="grid">
        <Bookmark size={20} aria-hidden fill={on ? 'currentColor' : 'none'} />
      </motion.span>
    </motion.button>
  );
}
