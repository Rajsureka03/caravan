'use client';
import { useRouter } from 'next/navigation';
import { CampusSocial } from '@/components/campus/CampusSocial';

/** /next/campus (Dec 16, 2026): Caravan Campus, the community social app for students at U.S. universities. Own layout, no rail. */
export default function CampusPage() {
  const router = useRouter();
  return <CampusSocial onHome={() => router.push('/events/')} />;
}
