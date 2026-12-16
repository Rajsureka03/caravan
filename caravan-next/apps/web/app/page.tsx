import { Redirect } from '@/components/nav/Redirect';

/** /next opens on Feed (Dec 16, 2026, Raj: four primary tabs, Feed first). */
export default function Home() { return <Redirect to="/feed/" />; }
