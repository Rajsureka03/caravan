import { Redirect } from '@/components/nav/Redirect';
import { DISCOVER_DEFAULT } from '@/components/nav/navModel';

/** Discover without a sub-tab opens Events (Dec 16, 2026). The old places page is still in Ask Caravan (/chat#discover). */
export default function Page() { return <Redirect to={DISCOVER_DEFAULT.href} />; }
