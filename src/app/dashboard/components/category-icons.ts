import type { ComponentCategory } from '@/lib/types';
import { Box, Cpu, Fan, HardDrive, MemoryStick, Monitor, Server, Zap } from 'lucide-react';

export const iconMap: Record<ComponentCategory['icon'], React.ElementType> = {
  Cpu,
  Monitor,
  Server,
  MemoryStick,
  HardDrive,
  Zap,
  Box,
  Fan
};
