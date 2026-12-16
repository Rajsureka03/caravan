import { Redirect } from '@/components/nav/Redirect';
import { OPTIONS_DEFAULT } from '@/components/nav/navModel';

/** Options without a sub-tab opens People (Dec 16, 2026). */
export default function Page() { return <Redirect to={OPTIONS_DEFAULT.href} />; }
