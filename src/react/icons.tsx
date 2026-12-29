import type { ReactNode } from 'react';

function Icon({ children, fill = false }: { children: ReactNode; fill?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export const PlayIcon = () => <Icon fill><path d="M7 4.6v14.8c0 .8.9 1.3 1.6.8l11-7.4c.6-.4.6-1.2 0-1.6l-11-7.4C7.9 3.3 7 3.8 7 4.600Z" /></Icon>;
export const PauseIcon = () => <Icon fill><rect x="6" y="4" width="4.2" height="16" rx="1.2" /><rect x="13.8" y="4" width="4.2" height="16" rx="1.2" /></Icon>;
export const ReplayIcon = () => <Icon><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4v4.500h4.5" /></Icon>;
export const RewindIcon = () => <Icon><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" /><path d="M4.5 4v4h4" /><text x="12" y="15" textAnchor="middle" fontSize="7" fontWeight="700" fill="currentColor" stroke="none">10</text></Icon>;
export const ForwardIcon = () => <Icon><path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5" /><path d="M19.5 4v4h-4" /><text x="12" y="15" textAnchor="middle" fontSize="7" fontWeight="700" fill="currentColor" stroke="none">10</text></Icon>;
export const VolumeIcon = () => <Icon><path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500H4Z" fill="currentColor" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /></Icon>;
export const MutedIcon = () => <Icon><path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500H4Z" fill="currentColor" /><path d="m16 9.5 5 5m0-5-5 5" /></Icon>;
export const CaptionsIcon = () => <Icon><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M10.5 10.500a2 2 0 1 0 0 3M17 10.500a2 2 0 1 0 0 3" /></Icon>;
export const ChaptersIcon = () => <Icon><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth="2.8" /></Icon>;
export const SearchIcon = () => <Icon><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></Icon>;
export const QualityIcon = () => <Icon><path d="M4 7h9m5 0h2M4 17h2m5 0h9" /><circle cx="15.5" cy="7" r="2.3" /><circle cx="8.5" cy="17" r="2.3" /></Icon>;
export const PipIcon = () => <Icon><rect x="3" y="5" width="18" height="14" rx="2" /><rect x="12" y="11.5" width="6.5" height="5" rx="1" fill="currentColor" stroke="none" /></Icon>;
export const FullscreenIcon = () => <Icon><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></Icon>;
export const ExitFullscreenIcon = () => <Icon><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" /></Icon>;
export const FastIcon = () => <Icon fill><path d="M3 6.200v11.600c0 .7.800 1.100 1.400.7L12 13v4.800c0 .7.800 1.100 1.400.7l8.200-5.800c.500-.4.500-1.100 0-1.400l-8.200-5.800c-.6-.4-1.400 0-1.400.7V11L4.400 5.500C3.800 5.100 3 5.500 3 6.200Z" /></Icon>;
export const BackwardIcon = () => <Icon fill><path d="M21 6.200v11.600c0 .7-.8 1.100-1.400.7L12 13v4.800c0 .7-.8 1.100-1.400.7l-8.200-5.800c-.5-.4-.5-1.100 0-1.400l8.200-5.800c.6-.4 1.400 0 1.400.7V11l7.600-5.500c.6-.4 1.400 0 1.400.7Z" /></Icon>;
export const CloseIcon = () => <Icon><path d="m6 6 12 12M18 6 6 18" /></Icon>;
export const GiftIcon = () => <Icon><rect x="4" y="11" width="16" height="9" rx="1.500" /><path d="M3 7.500h18V11H3zM12 7.500V20M12 7.500C9.500 7.500 7.500 6.500 7.500 5S10.500 2.800 12 7.500c1.500-4.700 4.500-4 4.500-2.500S14.500 7.500 12 7.500Z" /></Icon>;
export const CheckIcon = () => <Icon><path d="m5 12.5 4.5 4.500L19 7.5" /></Icon>;
