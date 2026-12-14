import type { ReactNode } from 'react'

const base = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
}

const make = (children: ReactNode) => () => (
  <svg {...base} className="ui-icon" aria-hidden="true">{children}</svg>
)

export const IconScreen = make(
  <>
    <rect x="3" y="4" width="18" height="13" rx="2" />
    <path d="M8 21h8M12 17v4" />
  </>
)
export const IconScreenOff = make(
  <>
    <rect x="3" y="4" width="18" height="13" rx="2" />
    <path d="M8 21h8M12 17v4M3 3l18 18" />
  </>
)
export const IconNew = make(<path d="M12 5v14M5 12h14" />)
export const IconPanel = make(<><rect x="4" y="4" width="16" height="16" rx="2" /><path d="m13 8-4 4 4 4" /></>)
export const IconUser = make(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="2.5" /><path d="M7 18a5 5 0 0 1 10 0" /></>)
export const IconLogout = make(<path d="M10 5H5v14h5m-1-7h11m-4-4 4 4-4 4" />)
export const IconImage = make(<><rect x="4" y="4" width="16" height="16" rx="2" /><circle cx="9" cy="9" r="1.5" /><path d="m4 17 5-4 3 2 3-4 5 4" /></>)
export const IconDocument = make(<path d="M13 3H6v18h12V8l-5-5v5h5M9 12h6m-6 4h6" />)
export const IconPaperclip = make(<path d="m8 13 6-6a2 2 0 0 1 3 3l-8 8a4 4 0 0 1-6-6l9-9a5 5 0 0 1 7 7l-8 8" />)
export const IconEdit = make(<path d="m15 5 4 4M4 20l4-.8L20 7a2.8 2.8 0 0 0-4-4L4.8 15z" />)
export const IconSun = make(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19" />
  </>
)
export const IconMoon = make(<path d="M20.9 13.4A9 9 0 0 1 10.6 3.1 9 9 0 1 0 20.9 13.4Z" />)
export const IconGear = make(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </>
)
export const IconMin = make(<path d="M5 12h14" />)
export const IconExpand = make(<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />)
export const IconShrink = make(<path d="M14 10l7-7M10 14l-7 7M20 10h-6V4M4 14h6v6" />)
export const IconClose = make(<path d="M6 6l12 12M18 6L6 18" />)
export const IconCheck = make(<path d="m5 12 4 4L19 6" />)
export const IconChevronDown = make(<path d="m6 9 6 6 6-6" />)
export const IconSearch = make(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>)
export const IconArrowLeft = make(<path d="m11 5-7 7 7 7M4 12h16" />)
export const IconArrowRight = make(<path d="M4 12h16m-7-7 7 7-7 7" />)
export const IconList = make(<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />)
export const IconDownload = make(<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" />)
export const IconTerminal = make(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m7 8 4 4-4 4m6 0h4" /></>)
export const IconBook = make(<path d="M12 6c-2-2-6-2-9-1v14c3-1 7-1 9 1 2-2 6-2 9-1V5c-3-1-7-1-9 1Zm0 0v14" />)
export const IconSupport = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-2.9 2-2.9 4m0 3h.01" />
  </>
)
export const IconLock = make(<><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3" /></>)
export const IconSend = make(<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />)
export const IconMic = make(
  <>
    <rect x="9" y="2" width="6" height="13" rx="3" />
    <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6" />
  </>
)
export const IconStop = make(<rect x="6" y="6" width="12" height="12" rx="2" />)
export const IconCopy = make(
  <>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </>
)
export const IconEye = make(
  <>
    <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
    <circle cx="12" cy="12" r="2.5" />
  </>
)
export const IconEyeOff = make(
  <>
    <path d="m3 3 18 18M9.5 6.3A11 11 0 0 1 12 6c6.5 0 10 6 10 6a15 15 0 0 1-3 3.5M6.2 7.9A15 15 0 0 0 2 12s3.5 6 10 6a11 11 0 0 0 4.1-.8" />
  </>
)
export const IconTrash = make(
  <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
)
