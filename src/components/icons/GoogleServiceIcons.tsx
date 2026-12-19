import React from 'react';
import { GoogleServiceId } from '../../types/workspace';

interface IconProps {
  className?: string;
  size?: number;
}

/**
 * Official-style 4-point Gemini sparkle icon using Gemini's signature gradient
 * (#4285F4 -> #9B72CB -> #D96570).
 */
export const GeminiSparkleIcon: React.FC<IconProps & { animated?: boolean; idSuffix?: string }> = ({
  className = '',
  size = 24,
  animated = false,
  idSuffix = 'brand',
}) => {
  const gradId = `gemini-grad-${idSuffix}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${animated ? 'animate-sparkle-enter' : ''} ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="52%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path
        d="M14 1.75C14 8.515 19.485 14 26.25 14C19.485 14 14 19.485 14 26.25C14 19.485 8.515 14 1.75 14C8.515 14 14 8.515 14 1.75Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
};

/**
 * Classic Google 9-dot Apps Launcher grid icon.
 */
export const GoogleNineDotIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <circle cx="5" cy="5" r="2" />
    <circle cx="12" cy="5" r="2" />
    <circle cx="19" cy="5" r="2" />
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
    <circle cx="5" cy="19" r="2" />
    <circle cx="12" cy="19" r="2" />
    <circle cx="19" cy="19" r="2" />
  </svg>
);

/**
 * Official-style 4-color Google "G" icon (for Google Search Data Grounding badge).
 */
export const GoogleGIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M21.35 11.1H12.2V14.75H17.45C17.2 16.05 16.45 17.15 15.35 17.85V20.25H18.5C20.35 18.55 21.45 16.05 21.45 13.05C21.45 12.35 21.4 11.7 21.35 11.1Z" fill="#4285F4" />
    <path d="M12.2 21.9C14.8 21.9 17 21.05 18.5 19.65L15.35 17.25C14.5 17.8 13.45 18.15 12.2 18.15C9.7 18.15 7.6 16.45 6.85 14.2H3.6V16.65C5.15 19.75 8.4 21.9 12.2 21.9Z" fill="#34A853" />
    <path d="M6.85 14.2C6.65 13.6 6.55 12.95 6.55 12.3C6.55 11.65 6.65 11 6.85 10.4V7.95H3.6C2.9 9.25 2.55 10.75 2.55 12.3C2.55 13.85 2.9 15.35 3.6 16.65L6.85 14.2Z" fill="#FBBC04" />
    <path d="M12.2 6.45C13.6 6.45 14.85 6.95 15.85 7.9L18.55 5.2C16.95 3.7 14.8 2.7 12.2 2.7C8.4 2.7 5.15 4.85 3.6 7.95L6.85 10.4C7.6 8.15 9.7 6.45 12.2 6.45Z" fill="#EA4335" />
  </svg>
);

/**
 * Clean, official-style Google 4-color service vector icons for the exact 13 enabled services.
 */
export const GoogleServiceIcon: React.FC<{
  serviceId: GoogleServiceId;
  size?: number;
  className?: string;
}> = ({ serviceId, size = 24, className = '' }) => {
  switch (serviceId) {
    case 'maps':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 2.5C7.86 2.5 4.5 5.86 4.5 10C4.5 14.95 10.62 20.52 11.42 21.22C11.75 21.51 12.25 21.51 12.58 21.22C13.38 20.52 19.5 14.95 19.5 10C19.5 5.86 16.14 2.5 12 2.5Z" fill="#34A853" />
          <path d="M12 2.5C7.86 2.5 4.5 5.86 4.5 10C4.5 11.73 5.09 13.33 6.08 14.6L12 8.68V2.5Z" fill="#EA4335" />
          <path d="M12 2.5V8.68L17.92 14.6C18.91 13.33 19.5 11.73 19.5 10C19.5 5.86 16.14 2.5 12 2.5Z" fill="#4285F4" />
          <path d="M6.08 14.6C7.54 16.47 9.69 18.67 11.02 19.95L15.46 15.5L12 12.04L6.08 14.6Z" fill="#FBBC04" />
          <circle cx="12" cy="9.8" r="2.9" fill="#FFFFFF" />
        </svg>
      );

    case 'meet':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="5.5" width="12.5" height="13" rx="2.5" fill="#00832D" />
          <path d="M3 8C3 6.62 4.12 5.5 5.5 5.5H10V11H3V8Z" fill="#4285F4" />
          <path d="M10 5.5H13C14.38 5.5 15.5 6.62 15.5 8V11H10V5.5Z" fill="#FBBC04" />
          <path d="M3 11H10V18.5H5.5C4.12 18.5 3 17.38 3 16V11Z" fill="#34A853" />
          <path d="M15.5 10L20.3 6.45C20.96 5.96 21.9 6.43 21.9 7.25V16.75C21.9 17.57 20.96 18.04 20.3 17.55L15.5 14V10Z" fill="#00AC47" />
        </svg>
      );

    case 'calendar':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="4" width="17" height="16.5" rx="3" fill="#FFFFFF" stroke="#4285F4" strokeWidth="1.8" />
          <path d="M3.5 7C3.5 5.34 4.84 4 6.5 4H17.5C19.16 4 20.5 5.34 20.5 7V8.5H3.5V7Z" fill="#4285F4" />
          <path d="M17.5 17.5L20.5 14.5V17.5C20.5 19.16 19.16 20.5 17.5 20.5H14.5L17.5 17.5Z" fill="#EA4335" />
          <path d="M6.5 20.5H14.5V18.5H6.5C4.84 18.5 3.5 17.16 3.5 15.5V17.5C3.5 19.16 4.84 20.5 6.5 20.5Z" fill="#34A853" />
          <rect x="8.2" y="11" width="2.2" height="5.2" rx="0.6" fill="#1A73E8" />
          <rect x="12.2" y="11" width="3.6" height="5.2" rx="0.9" fill="#1A73E8" />
        </svg>
      );

    case 'gmail':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" fill="#FFFFFF" />
          <path d="M4.5 19H6.5V10.8L2.5 7.8V17C2.5 18.1 3.4 19 4.5 19Z" fill="#4285F4" />
          <path d="M17.5 19H19.5C20.6 19 21.5 18.1 21.5 17V7.8L17.5 10.8V19Z" fill="#34A853" />
          <path d="M17.5 10.8L21.5 7.8V7C21.5 5.6 19.9 4.8 18.8 5.65L17.5 6.65V10.8Z" fill="#FBBC04" />
          <path d="M6.5 10.8V6.65L12 10.8L17.5 6.65V10.8L12 14.95L6.5 10.8Z" fill="#EA4335" />
          <path d="M2.5 7V7.8L6.5 10.8V6.65L5.2 5.65C4.1 4.8 2.5 5.6 2.5 7Z" fill="#C5221F" />
        </svg>
      );

    case 'drive':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M8.7 4H15.3L21.5 14.7L18.2 20.2L12 9.6L8.7 4Z" fill="#FBBC04" />
          <path d="M2.5 14.7L8.7 4L12 9.6L5.8 20.2L2.5 14.7Z" fill="#34A853" />
          <path d="M5.8 20.2L9.1 14.7H21.5L18.2 20.2H5.8Z" fill="#4285F4" />
        </svg>
      );

    case 'docs':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6 2.75H14.5L19.5 7.75V19.25C19.5 20.35 18.6 21.25 17.5 21.25H6.5C5.4 21.25 4.5 20.35 4.5 19.25V4.75C4.5 3.65 5.4 2.75 6 2.75Z" fill="#4285F4" />
          <path d="M14.5 2.75V7.75H19.5L14.5 2.75Z" fill="#A8C7FA" />
          <rect x="7.5" y="11" width="9" height="1.5" rx="0.75" fill="#FFFFFF" />
          <rect x="7.5" y="14" width="9" height="1.5" rx="0.75" fill="#FFFFFF" />
          <rect x="7.5" y="17" width="6" height="1.5" rx="0.75" fill="#FFFFFF" />
        </svg>
      );

    case 'sheets':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6.5 2.75H14.5L19.5 7.75V19.25C19.5 20.35 18.6 21.25 17.5 21.25H6.5C5.4 21.25 4.5 20.35 4.5 19.25V4.75C4.5 3.65 5.4 2.75 6.5 2.75Z" fill="#34A853" />
          <path d="M14.5 2.75V7.75H19.5L14.5 2.75Z" fill="#A8DAB5" />
          <rect x="7.5" y="11" width="9" height="6.8" rx="1" stroke="#FFFFFF" strokeWidth="1.4" />
          <line x1="7.5" y1="14.4" x2="16.5" y2="14.4" stroke="#FFFFFF" strokeWidth="1.3" />
          <line x1="12" y1="11" x2="12" y2="17.8" stroke="#FFFFFF" strokeWidth="1.3" />
        </svg>
      );

    case 'slides':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6.5 2.75H14.5L19.5 7.75V19.25C19.5 20.35 18.6 21.25 17.5 21.25H6.5C5.4 21.25 4.5 20.35 4.5 19.25V4.75C4.5 3.65 5.4 2.75 6.5 2.75Z" fill="#FBBC04" />
          <path d="M14.5 2.75V7.75H19.5L14.5 2.75Z" fill="#FDE293" />
          <rect x="7.5" y="11.2" width="9" height="6" rx="1" fill="#FFFFFF" />
        </svg>
      );

    case 'forms':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6.5 2.75H14.5L19.5 7.75V19.25C19.5 20.35 18.6 21.25 17.5 21.25H6.5C5.4 21.25 4.5 20.35 4.5 19.25V4.75C4.5 3.65 5.4 2.75 6.5 2.75Z" fill="#7627BB" />
          <path d="M14.5 2.75V7.75H19.5L14.5 2.75Z" fill="#D7AEFB" />
          <circle cx="8.3" cy="11.8" r="1" fill="#FFFFFF" />
          <rect x="10.5" y="11.1" width="6" height="1.4" rx="0.7" fill="#FFFFFF" />
          <circle cx="8.3" cy="15.3" r="1" fill="#FFFFFF" />
          <rect x="10.5" y="14.6" width="6" height="1.4" rx="0.7" fill="#FFFFFF" />
        </svg>
      );

    case 'keep':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="3" width="16" height="18" rx="3" fill="#FBBC04" />
          <path d="M12 7.2C9.9 7.2 8.2 8.9 8.2 11C8.2 12.4 8.95 13.6 10.1 14.25V15.5C10.1 15.9 10.4 16.2 10.8 16.2H13.2C13.6 16.2 13.9 15.9 13.9 15.5V14.25C15.05 13.6 15.8 12.4 15.8 11C15.8 8.9 14.1 7.2 12 7.2Z" fill="#FFFFFF" />
          <rect x="10.2" y="17.2" width="3.6" height="1.3" rx="0.65" fill="#FFFFFF" />
        </svg>
      );

    case 'tasks':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="#4285F4" />
          <path d="M8.3 12.2L10.8 14.7L16.3 9.2" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'chat':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="4.5" width="14.5" height="11" rx="2.5" fill="#34A853" />
          <path d="M6.5 15.5V19.5L10.8 15.5H6.5Z" fill="#00832D" />
          <rect x="8.5" y="8.5" width="12.5" height="9.5" rx="2.5" fill="#00AC47" />
        </svg>
      );

    case 'contacts':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="#1A73E8" />
          <circle cx="12" cy="9.5" r="3" fill="#FFFFFF" />
          <path d="M6.8 17.4C7.9 15.2 9.8 14.1 12 14.1C14.2 14.1 16.1 15.2 17.2 17.4" fill="#FFFFFF" />
        </svg>
      );
  }
};
