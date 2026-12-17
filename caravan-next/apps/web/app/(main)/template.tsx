/**
 * Page entry (Dec 16, 2026): every navigation re-mounts this template, so the new page fades in with an 8px rise
 * (`.route-in`, 220ms strong ease-out, CSS so it runs on the compositor and never waits for hydration or blocks a tap).
 * The keyframes end on no transform, so fixed-position children are back to the viewport the moment it finishes.
 * Reduced motion: the global rule in globals.css ends the animation at once.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="route-in">{children}</div>;
}
