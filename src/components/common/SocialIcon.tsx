import { Globe } from 'lucide-react';
import type { SocialLinkRecord } from '../../data/cmsSchema';

interface SocialIconProps {
  social: Pick<SocialLinkRecord, 'id' | 'name' | 'shortLabel' | 'url'>;
  className?: string;
}

type SocialKind = 'vk' | 'telegram' | 'instagram' | 'youtube' | 'whatsapp' | 'ok' | 'generic';

function detectSocialKind(social: SocialIconProps['social']): SocialKind {
  const haystack = `${social.id} ${social.name} ${social.shortLabel} ${social.url}`.toLowerCase();
  let host = '';
  try {
    host = new URL(social.url).hostname.toLowerCase();
  } catch {
    host = '';
  }

  if (
    host.includes('vk.com') ||
    host.includes('vk.ru') ||
    social.id === 'vk' ||
    haystack.includes('вконтакте')
  ) {
    return 'vk';
  }
  if (
    host === 't.me' ||
    host.endsWith('.t.me') ||
    host.includes('telegram.') ||
    social.id === 'telegram' ||
    haystack.includes('telegram') ||
    haystack.includes('телеграм')
  ) {
    return 'telegram';
  }
  if (host.includes('instagram.') || haystack.includes('instagram')) {
    return 'instagram';
  }
  if (host.includes('youtube.') || host === 'youtu.be' || haystack.includes('youtube')) {
    return 'youtube';
  }
  if (host.includes('wa.me') || host.includes('whatsapp.') || haystack.includes('whatsapp')) {
    return 'whatsapp';
  }
  if (host.includes('ok.ru') || haystack.includes('однокласс')) {
    return 'ok';
  }
  return 'generic';
}

export function SocialIcon({ social, className = 'h-4 w-4' }: SocialIconProps) {
  const kind = detectSocialKind(social);

  switch (kind) {
    case 'vk':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M13.162 18.994c.609 0 .858-.406.851-.915-.031-1.917.714-2.949 2.059-1.604 1.488 1.488 1.796 2.519 3.603 2.519h3.2c.808 0 1.126-.26 1.126-.668 0-.863-1.421-2.386-2.625-3.504-1.686-1.565-1.765-1.602-.313-3.486 1.801-2.339 4.157-5.336 2.073-5.336h-3.981c-.772 0-.828.435-1.103 1.083-.995 2.347-2.886 5.387-3.604 4.922-.751-.485-.407-2.406-.35-5.261.015-.754.011-1.271-1.141-1.539-.629-.145-1.241-.205-1.809-.205-2.273 0-3.841.953-2.95 1.119 1.571.293 1.42 3.692 1.054 5.16-.638 2.556-3.036-2.024-4.035-4.305-.241-.548-.315-.974-1.175-.974h-3.255c-.492 0-.787.16-.787.516 0 .602 2.96 6.72 5.786 9.77 2.756 2.975 5.48 2.708 7.376 2.708z" />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M21.944 4.213a1.3 1.3 0 0 0-1.362-.202L2.764 11.178c-1.084.436-1.076 1.044-.198 1.314l4.573 1.427 10.614-6.696c.5-.304.958-.14.582.194l-8.598 7.758-.316 4.72c.463 0 .668-.212.927-.462l2.228-2.167 4.633 3.423c.854.471 1.468.229 1.681-.791l3.04-14.335c.312-1.25-.477-1.816-1.006-1.35z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.141 5.266-1.391a9.923 9.923 0 0 0 4.766 1.219c5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.828 14.078c-.25.703-1.438 1.344-2 1.422-.516.078-1.172.109-1.891-.125-.438-.141-1-.328-1.719-.641-3.031-1.312-5-4.359-5.156-4.562-.156-.203-1.234-1.641-1.234-3.125s.781-2.219 1.062-2.516c.281-.297.609-.375.812-.375.203 0 .406.003.578.016.188.016.438-.078.688.531.25.609.859 2.094.938 2.25.078.156.125.344.031.547-.094.203-.141.328-.297.5-.156.172-.312.391-.453.516-.156.156-.312.312-.141.625.172.312.781 1.297 1.672 2.094 1.156 1.031 2.125 1.344 2.438 1.5.312.156.484.125.672-.078.188-.203.781-.906.984-1.219.203-.312.406-.266.688-.156.281.109 1.781.844 2.094 1 .312.156.516.234.594.359.078.125.078.734-.172 1.438z" />
        </svg>
      );
    case 'ok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.5a4.75 4.75 0 1 0 0 9.5 4.75 4.75 0 0 0 0-9.5zm0 2.5a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5zm-4.58 8.2a1.25 1.25 0 0 0-.62 2.34 10.6 10.6 0 0 0 3.74 1.13l-3.09 3.09a1.25 1.25 0 1 0 1.77 1.77L12 18.75l2.78 2.78a1.25 1.25 0 0 0 1.77-1.77l-3.09-3.09a10.6 10.6 0 0 0 3.74-1.13 1.25 1.25 0 1 0-1.15-2.22 8.2 8.2 0 0 1-8.1 0 1.24 1.24 0 0 0-.53-.12z" />
        </svg>
      );
    default:
      return <Globe className={className} aria-hidden="true" />;
  }
}
