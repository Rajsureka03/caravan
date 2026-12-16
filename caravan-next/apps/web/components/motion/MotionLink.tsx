'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';

/** next/link as a motion component, so a link can take whileTap itself (no focusable wrapper div around it). */
export const MotionLink = motion.create(Link);
