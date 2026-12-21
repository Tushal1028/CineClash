'use client';
import type { ButtonHTMLAttributes } from 'react';
import { Icon } from './Icon';

const TONES = {
  pink: ['linear-gradient(#ff7ac0,#ff3f9a)', '#b01766'],
  yellow: ['linear-gradient(#ffd23f,#ffa21a)', '#b86a00'],
  green: ['linear-gradient(#8ff04a,#33c24a)', '#1c7a2c'],
  blue: ['linear-gradient(#5ccaff,#2a7bff)', '#1647b8'],
  purple: ['linear-gradient(#b18cff,#7c3aed)', '#4a1d96'],
  ghost: ['linear-gradient(rgba(255,255,255,.28),rgba(255,255,255,.12))', 'rgba(20,8,60,.45)'],
} as const;

export function BigButton({
  tone = 'pink', size = 'md', icon, className = '', style, children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONES; size?: 'sm' | 'md' | 'lg'; icon?: string }) {
  const [bg, edge] = TONES[tone];
  const sz = size === 'lg' ? 'text-xl px-9 py-4 gap-3' : size === 'sm' ? 'text-sm px-4 py-2 gap-1.5' : 'text-base gap-2';
  return (
    <button
      {...rest}
      className={`chunky inline-flex items-center justify-center ${sz} ${className}`}
      style={{ background: bg, ['--edge' as string]: edge, ...style } as React.CSSProperties}
    >
      {icon && <Icon name={icon} size={size === 'lg' ? 24 : size === 'sm' ? 16 : 20} />}
      {children}
    </button>
  );
}
