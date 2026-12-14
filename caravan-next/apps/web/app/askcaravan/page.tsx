import type { Metadata } from 'next';
import { AmbientMesh } from '@/components/glass/AmbientMesh';
import { Workspace } from '@/components/askcaravan/Workspace';

export const metadata: Metadata = { title: 'AskCaravan', description: 'One place to find events, people, housing, the market and the feed, and act on them.' };

/** AskCaravan: the single-tab workspace. Outside the (main) layout on purpose: no six-tab dock here. */
export default function AskCaravanPage() {
  return (<><AmbientMesh /><Workspace /></>);
}
