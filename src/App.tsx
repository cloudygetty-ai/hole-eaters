import { useState, useEffect, useCallback, useRef, useMemo, type ReactNode } from 'react'
import type * as maplibregl from "maplibre-gl";
import { SpotSheet, AddSpotSheet, SpotsReviewQueue, type SpotsTheme } from './components/Spots'
import { GlowSheet, DropGlowSheet } from './components/Afterglow'
import { useGlowLayer } from './lib/useGlowLayer'
import type { Glow } from './lib/afterglow'
import { spotMarkerEl } from './lib/spotMarker'
import { MediaImg, MediaVideo } from './components/Media'
import { NavButton, StickyClose } from './components/NavButton'
import { EnlargeablePhoto } from './components/PhotoViewer'
import { useBackClose } from './lib/backStack'
import { LocationBlockedBanner, GoLiveButton, type LiveTheme } from './components/LiveAndLocation'
import { holdWakeLock, watchLocationPermission, LIVE_MAX_MS, LIVE_SYNC_MS, NORMAL_SYNC_MS, type LocStatus, deferLocation, clearLocationDeferred, locationDeferred, requestLocationOnce } from './lib/goLive'
import { C as V, F as VF, T as VTYPE } from './styles/tokens'
import { getSpots, requestVenues, shouldRequestVenues, type Spot } from './lib/spots'
import { loadMapLib, type MapLib } from './lib/mapLib'
import { ArrowUp, ChevronDown, Video, VideoOff } from 'lucide-react'
import { pushSupported, requestPushPermission, subscribeToPush, unsubscribeFromPush, isIosBrowserTab, notify, onInAppNotification } from './lib/push'
import { supabase, savePushSubscription, deletePushSubscription, getLikesReceived, startConversation, isMutualMatch, signInAnon, signUpEmail, signInEmail, upgradeAnon, sendPasswordReset, logProfileView, getProfileViews, markMessagesRead, getUnreadCounts, upsertProfile, updateLocation, setOnline, getNearbyUsers, likeUser, getMatches, getMessages, subscribeToMessages, uploadMedia, getGlobalMessages, sendGlobalMessage, subscribeToGlobalChat, checkIsAdmin, getAdminStats, getAllProfiles, getReports, updateReportStatus, banUser, unbanUser, getBans, sendSignInLink, PROFILE_COLUMNS, getMyPrivate, savePrivacy, saveTimezone, getResponsiveness, getChatPrefs, type Privacy, ensureUserId, signChatMedia, blockUser, unblockUser, getBlockedIds, postGlobalMessage, getReviewSummary, getFlaggedReviews, moderateReview, type ReviewSummary, type FlaggedReview } from './lib/supabase'
import type { Profile, Match, Message, Report, Ban, ReportStatus, GlobalMessage } from './lib/supabase'
import { claimStoredReferral, claimSignupSource } from './lib/referrals'
import { logPromoVisit } from './lib/promo'
import { PromoStats } from './components/PromoStats'
import { presenceLabel } from './lib/presenceLabel'
import { registerWebPush, startPresence, unregisterWebPush, useOnlineIds } from './lib/citadel'
import { InviteBanner } from './components/InviteBanner'
import { PerkChips, SPOTLIGHT_GOLD } from './components/PerkChips'
import { useInvitePerks, useInviteRewardNotice } from './lib/useInvitePerks'
import type { Session, User } from '@supabase/supabase-js'
import { CoverBanner } from './components/CoverBanner'
import { ReviewsPanel, ReviewBadge, MyReviewsCard, type ReviewsTheme } from './components/Reviews'
import { sendSecure, uploadSecureFile, viewMessage, fileUrl, NoKeysError, type ChatView } from './lib/secureChat'
import { TodCard, TodPicker, type TodTheme } from './components/TruthOrDare'
import { pickTod, todFallback, todKey, type TodKind, type TodLevel } from './lib/truthOrDare'
import { ensureDeviceKey } from './lib/e2ee'
import { PrivacySettings, LockScreen, type PrivacyTheme } from './components/PrivacySettings'
import { ReportForm, SafetySheet, AnonPostSheet, type SafetyTarget, type SafetyTheme } from './components/SafetyActions'
import { Insights } from './components/Insights'
import { ProfileInsightCard } from './components/ProfileInsight'
import { PickedForYou, SecondChances } from './components/Discover'
import { lockEnabled, checkPin, clearPin, watchBackground } from './lib/appLock'
import { InstallPrompt } from './components/InstallPrompt'
import { setUnreadBadge } from './lib/appBadge'
import { takeLaunchFlag } from './lib/launchParams'
import { StickerPicker } from './components/StickerPicker'
import { isStickerUrl } from './lib/stickers'
import { ProfileDetailsFields, ProfileDetailsView, type DetailsTheme } from './components/ProfileDetails'
import { AnthemCard, AnthemField } from './components/Anthem'
import { anthemForSave } from './lib/anthem'
import { MAX_UPLOAD_MB, uploadErrorMessage, uploadTooBig } from './lib/uploadLimits'
import type { ProfileDetails } from './lib/profileDetails'
import { VideoFeed, type VideoTheme } from './components/VideoFeed'
import { AccountGate } from './components/AccountGate'
import { usePulseRooms, PULSE_TTL, type PulseRoom } from './lib/pulseRooms'
import { useNights, nightWhen, type Night } from './lib/nights'
import { EmptyMapCard } from './components/EmptyMapCard'
import { alertAskCopy, canAskForAlerts, markAlertAsked, type AlertReason } from './lib/alertAsk'
import { NightSheet, SpotNights, type NightCallbacks } from './components/Nights'
import { VideoModeration } from './components/VideoModeration'
import { AVAIL_DURATIONS, clearAvailable, durationLabel, liveStatus, setAvailable, timeLeft, type AvailMinutes } from './lib/availability'
import { TrioInbox, TrioInviteSheet, type TrioTheme } from './components/Trios'
import { getLastActivity, shortAgo, type LastActivity } from './lib/inbox'

// ─── Design Tokens ────────────────────────────────────────────────────────────
const C = {
  bg: '#08090d', surface: '#0f1018', surf2: '#161821', surf3: '#1d1f2b',
  border: 'rgba(255,255,255,0.06)', border2: 'rgba(255,255,255,0.1)',
  text: '#f0f0f5', dim: '#6b6d7d', muted: '#9497aa',
  accent: '#ff4d6d', green: '#22c55e', blue: '#4d79ff', amber: '#eab308',
  purple: '#a855f7', orange: '#f97316', ghost: '#64ffda', pulse: '#ff4d6d',
}
const VT_LABEL: React.CSSProperties = { ...VTYPE.label }
const DT: DetailsTheme = { accent: C.accent, surf3: C.surf3, border: C.border, border2: C.border2, text: C.text, muted: C.muted, dim: C.dim }
const FONT = "'DM Mono', 'Fira Code', monospace"
const TT: TodTheme = { accent: C.accent, surf2: C.surf2, surf3: C.surf3, border2: C.border2, text: C.text, muted: C.muted, dim: C.dim }
const PT: PrivacyTheme = { bg: C.bg, surface: C.surface, surf2: C.surf2, surf3: C.surf3, border: C.border, border2: C.border2, text: C.text, muted: C.muted, dim: C.dim, accent: C.accent, green: C.green }
const SFT: SafetyTheme = { surface: C.surface, surf2: C.surf2, surf3: C.surf3, border: C.border, border2: C.border2, text: C.text, muted: C.muted, dim: C.dim, accent: C.accent }
const LT: LiveTheme = { surface: C.surface, surf2: C.surf2, surf3: C.surf3, border2: C.border2, text: C.text, muted: C.muted, dim: C.dim, accent: C.accent, green: C.green }
const ST: SpotsTheme = { bg: C.bg, surface: C.surface, surf2: C.surf2, surf3: C.surf3, border: C.border, border2: C.border2, text: C.text, muted: C.muted, dim: C.dim, accent: C.accent, green: C.green, amber: C.amber }
const RT: ReviewsTheme = { accent: C.accent, surf3: C.surf3, border: C.border, border2: C.border2, text: C.text, muted: C.muted, dim: C.dim, green: C.green, amber: C.amber, orange: C.orange, red: '#ef4444' }
const DIS = { surf2: C.surf2, surf3: C.surf3, border: C.border, text: C.text, muted: C.muted, dim: C.dim, green: C.green }
const VT: VideoTheme = { bg: C.bg, surface: C.surface, surf2: C.surf2, surf3: C.surf3, border: C.border, border2: C.border2, text: C.text, dim: C.dim, muted: C.muted, accent: C.accent, font: FONT }
const AVAIL_FILTER = '__available' // list filter value for 'Available now'
const TRT: TrioTheme = { surface: C.surface, surf2: C.surf2, surf3: C.surf3, border: C.border, border2: C.border2, text: C.text, muted: C.muted, dim: C.dim, accent: C.accent, green: C.green, amber: C.amber }
const APP_VERSION = '1.0.0'
const CHANGELOG: { v: string; date: string; items: string[] }[] = [
  { v: '1.0.0', date: '2026', items: [
    'Live Pulse Rooms — proximity-gated ephemeral chat rooms',
    'Ghost Mode — invisible on map, anonymous in The Buffet',
    'Voice notes in 1:1 chat',
    'Who Viewed Me log',
    'Email auth with password reset',
    'Read receipts + unread badge',
    'Push notifications for matches and messages',
    'Block and Pass mechanics',
    'Share profile link',
    'Video profile support',
    'Tag filtering on nearby list',
    'Real GPS sync + distance display',
  ]},
]
const SANS = "'DM Sans', system-ui, sans-serif"
const ROLES = ['Top', 'Power Top', 'Bottom', 'Power Bottom', 'Versatile', 'Side']
const EMOJIS = ['🔥', '🐷', '🐻', '😈', '💦', '👅', '⛓️', '🌈']
const COLORS = [C.accent, C.purple, C.orange, '#ec4899', '#06b6d4', '#10b981']
const CRUISING = ['Hosting now', 'In my car', 'Come find me', 'Down for whatever', 'Just looking']
// Every feature is free for everyone (Ghost Mode, Street View, ...). Flip this back to gate features later.
const IS_PREMIUM = true

// ─── Global CSS ───────────────────────────────────────────────────────────────
const GCSS = `
  @keyframes he-sparkle { 0%,100% { filter: brightness(1) } 50% { filter: brightness(1.6) drop-shadow(0 0 3px #fff) } }
  @media (prefers-reduced-motion: reduce) { [style*='he-sparkle'] { animation: none !important } }
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=DM+Sans:wght@400;600;700;800&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: ${C.bg}; color: ${C.text}; font-family: ${SANS}; -webkit-font-smoothing: antialiased; }
  button { cursor: pointer; border: none; background: none; color: inherit; font-family: inherit; }
  input, textarea, select { font-family: inherit; }
  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: ${C.border2}; border-radius: 2px; }
  @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.4} }
  @keyframes slideUp { from{transform:translateY(100%);opacity:0} to{transform:translateY(0);opacity:1} }
  @keyframes fadeIn { from{opacity:0} to{opacity:1} }
  @keyframes ping { 0%{transform:scale(1);opacity:.8} 100%{transform:scale(2.5);opacity:0} }
  @keyframes ghostFloat { 0%,100%{transform:translate(-50%,-50%) translateY(0)} 50%{transform:translate(-50%,-50%) translateY(-5px)} }
  @keyframes pulseBeacon {
    0% { transform: translate(-50%,-50%) scale(1); opacity: 0.8; }
    100% { transform: translate(-50%,-50%) scale(3); opacity: 0; }
  }
  @keyframes roomGlow { 0%,100%{box-shadow:0 0 0 0 rgba(255,77,109,0.5)} 50%{box-shadow:0 0 0 10px rgba(255,77,109,0)} }
  @keyframes countdownShrink { from{width:100%} to{width:0%} }
  @keyframes slideDown { from{transform:translateY(-20px);opacity:0} to{transform:translateY(0);opacity:1} }
  .sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
  .skip-link { position:absolute; top:-40px; left:0; background:${C.accent}; color:#fff; padding:8px 16px; z-index:9999; font-weight:700; border-radius:0 0 8px 0; transition:top 0.2s; }
  .skip-link:focus { top:0; }
\``

// ─── Types ────────────────────────────────────────────────────────────────────

// Map entries are real profiles; `isSeed` is kept only as an optional flag on old code paths.
type SeedWithAI = Profile & { isSeed?: boolean }

// ─── Avatar ───────────────────────────────────────────────────────────────────
// Frame taken from the logo: bronze spiked star + jewelled ring. Large avatars (80+) get spikes and stones,
// medium (56+) get stones, small ones just the bronze band so they stay legible in lists.
const BRONZE_RING = 'conic-gradient(from 200deg, #6b4a2b, #c89a63, #f3d3a1, #a7773f, #5a3d22, #b98a52, #f0cc95, #8a6033, #6b4a2b)'
const BRONZE_SPIKE = 'conic-gradient(from 0deg, #8a6033, #e7c08a, #6b4a2b, #d9ad73, #5a3d22, #f0cc95, #7a5530, #c89a63, #8a6033)'
const DIAMOND = 'radial-gradient(circle at 40% 35%, rgba(255,255,255,.95) 0 18%, transparent 30%), conic-gradient(from 22deg, #ffffff, #8fa0b4, #f4f8fc, #6f7d8d, #ffffff, #b5c3d3, #eef3f8, #7b899a, #ffffff)'
const STAR_CLIP = (() => {
  const pts: string[] = []
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 36 : 50
    pts.push(`${(50 + Math.cos(a) * r).toFixed(2)}% ${(50 + Math.sin(a) * r).toFixed(2)}%`)
  }
  return `polygon(${pts.join(',')})`
})()

function Avatar({ user, size = 44, showStatus = true, ghost = false }: { user: Partial<Profile>; size?: number; showStatus?: boolean; ghost?: boolean }) {
  const jewelled = size >= 56 && !ghost
  const spiked = size >= 80 && !ghost
  const band = jewelled ? Math.round(size * 0.1) : Math.max(2, Math.round(size * 0.06))
  const stones = size >= 80 ? 16 : 12
  const stone = band * 0.82
  const ringR = size / 2 - band / 2
  const spikeSize = size * 1.32
  const dot = Math.min(size * 0.22, 18)

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      {spiked && (
        <div aria-hidden style={{ position: 'absolute', left: (size - spikeSize) / 2, top: (size - spikeSize) / 2, width: spikeSize, height: spikeSize, background: BRONZE_SPIKE, clipPath: STAR_CLIP, filter: 'drop-shadow(0 0 6px rgba(200,154,99,0.35))' }} />
      )}
      <div style={{
        position: 'relative', width: size, height: size, borderRadius: '50%', padding: band,
        background: ghost ? `${C.ghost}55` : BRONZE_RING,
        boxShadow: '0 0 0 1px rgba(0,0,0,0.6)',
      }}>
        <div style={{
          width: '100%', height: '100%', borderRadius: '50%',
          background: ghost ? 'rgba(100,255,218,0.06)' : `linear-gradient(135deg, ${user.color}88, ${user.color}22)`,
          boxShadow: 'inset 0 0 0 1.5px #140d07',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          overflow: 'hidden', fontSize: size * 0.4,
          filter: ghost ? 'grayscale(0.8) brightness(0.5)' : 'none',
        }}>
          {ghost ? '👻' : user.video_url
            ? <MediaVideo src={user.video_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} autoPlay muted loop playsInline
                fallback={user.photo_url ? <MediaImg src={user.photo_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" /> : user.emoji} />
            : user.photo_url
            ? <MediaImg src={user.photo_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
            : user.emoji}
        </div>
      </div>
      {jewelled && Array.from({ length: stones }, (_, i) => {
        const a = (i / stones) * Math.PI * 2 - Math.PI / 2
        return (
          <span key={i} aria-hidden style={{
            position: 'absolute', width: stone, height: stone, borderRadius: '50%',
            left: size / 2 + Math.cos(a) * ringR - stone / 2, top: size / 2 + Math.sin(a) * ringR - stone / 2,
            background: DIAMOND, boxShadow: '0 0 0 0.75px #5a3d22, 0 0 4px rgba(255,255,255,0.5)',
            animation: i % 5 === 0 ? `he-sparkle 3.2s ease-in-out ${i * 0.35}s infinite` : undefined,
          }} />
        )
      })}
      {showStatus && user.online && !ghost && (
        <div style={{ position: 'absolute', bottom: jewelled ? band * 0.5 : 1, right: jewelled ? band * 0.5 : 1, width: dot, height: dot, background: C.green, borderRadius: '50%', border: `2px solid ${C.bg}`, zIndex: 1 }} />
      )}
      {ghost && showStatus && (
        <div style={{ position: 'absolute', bottom: 1, right: 1, width: size * 0.26, height: size * 0.26, background: C.ghost, borderRadius: '50%', border: `2px solid ${C.bg}`, animation: 'pulse 1.5s infinite' }} />
      )}
    </div>
  )
}

// ─── My Pin ───────────────────────────────────────────────────────────────────
function MyPin({ profile, pos, onMove, isGhost }: { profile: Partial<Profile>; pos: { x: number; y: number }; onMove: (p: { x: number; y: number }) => void; isGhost: boolean }) {
  const dragging = useRef(false)
  const origin = useRef({ mx: 0, my: 0, px: 0, py: 0, rw: 0, rh: 0 })
  const [isDragging, setIsDragging] = useState(false)

  const onPointerDown = (e: React.PointerEvent) => {
    const r = document.querySelector('[data-map]')?.getBoundingClientRect()
    if (!r) return
    dragging.current = true; setIsDragging(true)
    origin.current = { mx: e.clientX, my: e.clientY, px: pos.x, py: pos.y, rw: r.width, rh: r.height }
    window.addEventListener('pointermove', onMove_)
    window.addEventListener('pointerup', onUp)
  }
  const onMove_ = (e: PointerEvent) => {
    if (!dragging.current) return
    const { mx, my, px, py, rw, rh } = origin.current
    onMove({ x: Math.max(4, Math.min(96, px + ((e.clientX - mx) / rw) * 100)), y: Math.max(4, Math.min(96, py + ((e.clientY - my) / rh) * 100)) })
  }
  const onUp = () => { dragging.current = false; setIsDragging(false); window.removeEventListener('pointermove', onMove_); window.removeEventListener('pointerup', onUp) }

  if (isGhost) return (
    <div style={{ position: 'absolute', left: `${pos.x}%`, top: `${pos.y}%`, animation: 'ghostFloat 3s ease-in-out infinite', zIndex: 100 }}>
      <div onPointerDown={onPointerDown} style={{ cursor: isDragging ? 'grabbing' : 'grab' }}>
        <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(100,255,218,0.05)', border: `2px dashed ${C.ghost}44`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>👻</div>
      </div>
      <div style={{ position: 'absolute', bottom: -18, left: '50%', transform: 'translateX(-50%)', fontSize: 9, color: C.ghost, fontFamily: FONT, whiteSpace: 'nowrap', opacity: 0.6 }}>ghost mode</div>
    </div>
  )

  return (
    <div style={{ position: 'absolute', left: `${pos.x}%`, top: `${pos.y}%`, transform: 'translate(-50%,-50%)', zIndex: 100 }}>
      {profile.cruising_status && (
        <div style={{ position: 'absolute', bottom: '115%', left: '50%', transform: 'translateX(-50%)', background: C.amber, color: '#000', padding: '3px 8px', borderRadius: 4, fontSize: 10, fontWeight: 700, whiteSpace: 'nowrap' }}>
          {profile.cruising_status}
        </div>
      )}
      <div onPointerDown={onPointerDown} style={{ cursor: isDragging ? 'grabbing' : 'grab' }}>
        <Avatar user={{ ...profile, online: true }} size={48} />
      </div>
      <div style={{ position: 'absolute', bottom: -4, left: '50%', transform: 'translateX(-50%)', width: 8, height: 8, borderRadius: '50%', background: profile.color, animation: 'ping 1.5s infinite', opacity: 0.5 }} />
    </div>
  )
}

// ─── Profile Drawer ───────────────────────────────────────────────────────────
function ProfileDrawer({ user, myId, onClose, onLike, onMessage, onTap, onBlock, onPass }: { user: SeedWithAI | (Profile & { isSeed?: false }); myId: string; onClose: () => void; onLike: () => void; onMessage: () => void; onTap: (stickerUrl: string) => void; onBlock: (id: string) => void; onPass: (id: string) => void }) {
  useBackClose(onClose)
  const [showTap, setShowTap] = useState(false)
  const [showTrio, setShowTrio] = useState(false)
  const [tab, setTab] = useState<'profile' | 'reviews' | 'report'>('profile')
  const [liked, setLiked] = useState(false)
  const [reviewSummary, setReviewSummary] = useState<ReviewSummary | null>(null)
  const [replyRate, setReplyRate] = useState<number | null>(null)
  useEffect(() => { if (!user.isSeed && myId) getResponsiveness(user.id).then(setReplyRate) }, [user.id, user.isSeed, myId])

  // Header badge (★ + flake level) loads with the drawer; the Reviews tab refreshes it after edits
  useEffect(() => {
    if (user.isSeed || !myId) return
    let live = true
    getReviewSummary(user.id).then(({ data }) => { if (live) setReviewSummary(data) })
    return () => { live = false }
  }, [user.id, user.isSeed, myId])

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 500, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} onClick={onClose} />
      <div style={{ position: 'relative', background: C.surf2, borderRadius: '20px 20px 0 0', padding: '0 0 32px', animation: 'slideUp 0.25s ease', maxHeight: '85vh', overflow: 'auto' }}>
        <StickyClose label="Close profile" onClick={onClose} />
        <CoverBanner url={user.details?.cover_url} videoUrl={user.video_url} height={150} accent={user.color} rounded>
          {liveStatus(user) && <div style={{ position: 'absolute', bottom: 12, right: 14, background: C.amber, color: '#000', padding: '4px 12px', borderRadius: 20, fontSize: 11, fontWeight: 700, zIndex: 2 }}>{liveStatus(user)}</div>}
        </CoverBanner>
        <div style={{ padding: '0 0 0 30px', marginTop: -44, marginBottom: 8, position: 'relative', zIndex: 2 }}>
          <div style={{ width: 84 }}><EnlargeablePhoto person={user}><Avatar user={user} size={84} /></EnlargeablePhoto></div>
        </div>
        <div style={{ display: 'flex', borderBottom: `1px solid ${C.border}`, padding: '0 20px' }}>
          {(['profile', 'reviews', 'report'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, color: tab === t ? user.color : C.dim, borderBottom: `2px solid ${tab === t ? user.color : 'transparent'}`, textTransform: 'capitalize' }}>{t}</button>
          ))}
        </div>
        <div style={{ padding: '20px 20px 8px' }}>
          {tab === 'profile' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 6 }}>
                <span style={{ fontSize: 22, fontWeight: 800, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</span>
                <span style={{ fontSize: 16, color: C.muted }}>{user.age}</span>
                <span style={{ marginLeft: 'auto', fontSize: 12, color: user.color, background: `${user.color}22`, padding: '3px 10px', borderRadius: 20, fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}>{user.role}</span>
              </div>
              {(user.spotlight || user.founder) && (
                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}><PerkChips spotlight={user.spotlight} founder={user.founder} /></div>
              )}
              <ReviewBadge summary={reviewSummary} theme={RT} onClick={() => setTab('reviews')} />
              {replyRate != null && (
                <div style={{ display: 'inline-block', fontSize: 12, color: C.muted, background: C.surf3, padding: '3px 10px', borderRadius: 10, marginBottom: 10 }}>
                  💬 {replyRate >= 8 ? 'Replies to almost everyone' : replyRate >= 5 ? 'Replies to about half' : 'Replies selectively'} · {replyRate}/10
                </div>
              )}
              <p style={{ color: C.muted, fontSize: 14, marginBottom: 14, lineHeight: 1.5 }}>{user.bio || 'No bio.'}</p>
              {user.tags?.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {user.tags.map(tag => <span key={tag} style={{ fontSize: 11, color: C.dim, background: C.surf3, padding: '3px 9px', borderRadius: 12, fontFamily: FONT }}>{tag}</span>)}
                </div>
              )}
              <AnthemCard url={(user as Profile).anthem_url} theme={DT} />
              <ProfileDetailsView details={(user as Profile).details} theme={DT} />
              {!user.isSeed && myId && <ProfileInsightCard targetId={user.id} theme={DT} />}
            </div>
          )}
          {tab === 'reviews' && (
            <div style={{ padding: '4px 0' }}>
              {user.isSeed ? (
                <div style={{ textAlign: 'center', padding: '20px 0' }}>
                  <div style={{ fontSize: 40, marginBottom: 8 }}>⭐</div>
                  <p style={{ color: C.muted, fontSize: 14 }}>Reviews aren't available for this profile.</p>
                </div>
              ) : (
                <ReviewsPanel targetId={user.id} targetName={user.name} myId={myId} theme={RT} onSummary={setReviewSummary} />
              )}
            </div>
          )}
          {tab === 'report' && (
            <div style={{ padding: '4px 0' }}>
              {user.isSeed || !myId ? (
                <p style={{ textAlign: 'center', color: C.muted, fontSize: 14, padding: '20px 0' }}>Reports aren't available for this profile.</p>
              ) : (
                <ReportForm theme={SFT} myId={myId} target={{ id: user.id, name: user.name }} onBlock={() => { onBlock(user.id); setTimeout(onClose, 400) }} />
              )}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, padding: '8px 20px 0' }}>
          {!user.isSeed && (
            <button onClick={() => onPass(user.id)} style={{ width: 46, height: 46, borderRadius: 12, background: 'rgba(107,114,128,0.12)', border: '1px solid rgba(107,114,128,0.25)', color: C.dim, fontWeight: 700, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }} aria-label="Pass">✕</button>
          )}
          <button aria-label={liked ? 'Liked' : 'Like'} onClick={() => { setLiked(true); onLike() }} style={{ flex: 1, height: 46, padding: '0 10px', whiteSpace: 'nowrap', minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, background: liked ? `${C.accent}33` : C.surf3, border: `1px solid ${liked ? C.accent : C.border2}`, color: liked ? C.accent : C.text, fontWeight: 700, fontSize: 14 }}>
            <span aria-hidden="true">{liked ? '❤️' : '🤙'}</span><span className="he-hide-xnarrow">{liked ? 'Liked' : 'Like'}</span>
          </button>
          {!user.isSeed && (
            <button aria-label="Send a tap" onClick={() => setShowTap(true)} style={{ width: 46, height: 46, borderRadius: 12, background: `${C.accent}18`, border: `1px solid ${C.accent}44`, fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>🍑</button>
          )}
          {!user.isSeed && (
            <button onClick={onMessage} style={{ flex: 1.2, height: 46, padding: '0 10px', whiteSpace: 'nowrap', minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, background: C.accent, color: '#fff', fontWeight: 800, fontSize: 14 }}><span className="he-hide-xnarrow" aria-hidden="true">💬</span><span>Message</span></button>
          )}
          {!user.isSeed && myId && (
            <button aria-label={`Invite ${user.name} to a 3-way`} title="Invite to a 3-way" onClick={() => setShowTrio(true)} style={{ width: 46, height: 46, borderRadius: 12, background: C.surf3, border: `1px solid ${C.border2}`, fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>👥</button>
          )}
          {user.isSeed && (
            <button onClick={onMessage} style={{ flex: 1, padding: '13px', borderRadius: 12, background: `${user.color}18`, border: `1px solid ${user.color}44`, color: user.color, fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <span>💬</span><span>Chat</span>
            </button>
          )}
        </div>
      </div>
      {showTrio && <TrioInviteSheet theme={TRT} myId={myId} third={user} onClose={() => setShowTrio(false)} onSent={() => { setShowTrio(false); showError(`👥 Invite sent. ${user.name} and your partner both need to say yes.`) }} />}
      {showTap && <StickerPicker title={`Send ${user.name} a tap`} onPick={url => { setShowTap(false); onTap(url) }} onClose={() => setShowTap(false)} background={C.surf2} border={C.border2} />}
    </div>
  )
}

// ─── Chat Screen ──────────────────────────────────────────────────────────────
function ChatScreen({ match, myId, other, onBack, onBlock, myPrivacy = {} }: { match: Match; myId: string; other: Profile; onBack: () => void; onBlock: (id: string) => void; myPrivacy?: Privacy }) {
  useBackClose(onBack)
  const [safetyOpen, setSafetyOpen] = useState(false)
  // Video calls only when neither of you turned them off; received photos blurred until tapped if you asked
  const [videoAllowed, setVideoAllowed] = useState(!myPrivacy.video_off)
  useEffect(() => { if (!myPrivacy.video_off) getChatPrefs(other.id).then(p => setVideoAllowed(p.video)) }, [other.id, myPrivacy.video_off])
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  const [messages, setMessages] = useState<ChatView[]>([])
  // Decrypted attachments → local blob: URLs (decrypted on this device only)
  const [files, setFiles] = useState<Record<string, string>>({})
  useEffect(() => {
    messages.forEach(m => {
      if (m.file && m.media_url && !files[m.media_url]) {
        const id = m.media_url
        fileUrl(m.file).then(u => { if (u) setFiles(prev => ({ ...prev, [id]: u })) })
      }
    })
  }, [messages]) // eslint-disable-line react-hooks/exhaustive-deps
  // The app-wide toast isn't on screen while a chat is open, so the chat shows its own notice
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const say = (text: string) => { setNotice(text); if (noticeTimer.current) clearTimeout(noticeTimer.current); noticeTimer.current = setTimeout(() => setNotice(null), 6000) }
  const secureError = (e: unknown, what: string) => {
    if (e instanceof NoKeysError) say(`🔒 ${other.name} needs to open Hole Eaters once before you can message them securely.`)
    else { console.error(`[chat] ${what} failed`, e); say(`${what} didn't send. Try again.`) }
  }
  // Private chat files → short-lived links. Re-signed every 50 min while the chat stays open.
  const [signed, setSigned] = useState<Record<string, string>>({})
  const [signEpoch, setSignEpoch] = useState(0)
  useEffect(() => { const t = setInterval(() => { setSigned({}); setSignEpoch(e => e + 1) }, 50 * 60_000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const need = messages.map(m => m.media_url).filter((u): u is string => !!u && u.startsWith('chat/') && !signed[u])
    if (need.length) signChatMedia([...new Set(need)]).then(res => setSigned(prev => ({ ...prev, ...res })))
  }, [messages, signEpoch]) // eslint-disable-line react-hooks/exhaustive-deps
  const mediaSrc = (u: string | null | undefined) => (u && u.startsWith('e2ee:') ? files[u] : u && u.startsWith('chat/') ? signed[u] : u) ?? undefined
  const [input, setInput] = useState('')
  const [uploading, setUploading] = useState(false)
  const [previewFile, setPreviewFile] = useState<File | null>(null)
  const [showStickers, setShowStickers] = useState(false)
  // 1-on-1 video call
  const [videoCall, setVideoCall] = useState(false)
  useBackClose(() => setVideoCall(false), videoCall)
  const myProfilePartial: Partial<Profile> = { id: myId }
  const { streams, micOn, camOn, toggleMic, toggleCam, error: videoError } = useWebRTC(`dm_${match.id}`, myProfilePartial, videoCall)
  // Voice note state
  const [recording, setRecording] = useState(false)
  const [recordingMs, setRecordingMs] = useState(0)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recordingTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Messages arrive from three sources (initial load, realtime, polling) plus our own sends; merge by id
  const mergeMessages = useCallback((incoming: ChatView[]) => {
    if (incoming.length === 0) return
    setMessages(prev => {
      const byId = new Map(prev.map(m => [m.id, m]))
      incoming.forEach(m => byId.set(m.id, m))
      return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
    })
  }, [])

  useEffect(() => {
    const load = () => getMessages(match.id).then(async ({ data }) => {
      if (!data) return
      mergeMessages(await Promise.all((data as ChatView[]).map(r => viewMessage(r, myId))))
      if ((data as Message[]).some(m => m.sender_id !== myId && !m.read_at)) markMessagesRead(match.id, myId).catch(() => {})
    })
    load()
    markMessagesRead(match.id, myId).catch(() => {})
    const sub = subscribeToMessages(match.id, (msg) => {
      viewMessage(msg as ChatView, myId).then(v => mergeMessages([v]))
      if (msg.sender_id !== myId) markMessagesRead(match.id, myId).catch(() => {})
    })
    // messages is in the realtime publication; this only backstops dropped sockets
    // (was a 4s poll per open chat). Refetch immediately when the tab comes back.
    const poll = setInterval(load, 30_000)
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(poll); document.removeEventListener('visibilitychange', onVisible); supabase.removeChannel(sub) }
  }, [match.id, myId, mergeMessages])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  // Voice recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4' })
      const chunks: BlobPart[] = []
      mr.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data) }
      mr.onstop = () => {
        const blob = new Blob(chunks, { type: mr.mimeType })
        setAudioBlob(blob)
        setAudioUrl(URL.createObjectURL(blob))
        stream.getTracks().forEach(t => t.stop())
      }
      mr.start()
      mediaRecorderRef.current = mr
      setRecording(true)
      setRecordingMs(0)
      recordingTimer.current = setInterval(() => setRecordingMs(ms => ms + 100), 100)
    } catch { say('Microphone access denied') }
  }

  const stopRecording = () => {
    mediaRecorderRef.current?.stop()
    setRecording(false)
    if (recordingTimer.current) clearInterval(recordingTimer.current)
  }

  const cancelVoice = () => { setAudioBlob(null); setAudioUrl(null); setRecordingMs(0) }

  const sendVoice = async () => {
    if (!audioBlob) return
    setUploading(true)
    const ext = audioBlob.type.includes('webm') ? 'webm' : 'm4a'
    const file = new File([audioBlob], `voice_${Date.now()}.${ext}`, { type: audioBlob.type })
    try {
      const m = await uploadSecureFile(match.id, myId, file, 'audio')
      mergeMessages([await sendSecure(match.id, myId, other.id, { m })])
    } catch (e) { secureError(e, 'Voice note') }
    cancelVoice(); setUploading(false)
  }

  const [showGame, setShowGame] = useState(false)
  const sendGame = async (kind: TodKind, level: TodLevel) => {
    setShowGame(false)
    const played = new Set(messages.flatMap(m => m.game ? [todKey(m.game)] : []))
    const g = pickTod(kind, level, played)
    try { mergeMessages([await sendSecure(match.id, myId, other.id, { g, t: todFallback(g) })]) }
    catch (e) { secureError(e, 'Truth or Dare') }
  }

  const sendSticker = async (url: string) => {
    setShowStickers(false)
    try { mergeMessages([await sendSecure(match.id, myId, other.id, { s: url })]) }
    catch (e) { secureError(e, 'Sticker') }
  }

  const send = async () => {
    if (audioBlob) { await sendVoice(); return }
    if (!input.trim() && !previewFile) return
    if (previewFile) {
      setUploading(true)
      try {
        const m = await uploadSecureFile(match.id, myId, previewFile, previewFile.type.startsWith('video') ? 'video' : 'image')
        mergeMessages([await sendSecure(match.id, myId, other.id, { m, t: input.trim() || undefined })])
      } catch (e) {
        if (e instanceof NoKeysError) secureError(e, 'Photo')
        else { console.error('[chat] attachment failed', e); say(uploadErrorMessage(e, previewFile.type.startsWith('video') ? 'video' : 'photo')) }
      }
      setPreviewFile(null); setUploading(false)
    } else {
      const text = input
      setInput('')
      try { mergeMessages([await sendSecure(match.id, myId, other.id, { t: text })]) }
      catch (e) { secureError(e, 'Message'); setInput(text) }
      return
    }
    setInput('')
  }

  const fmtMs = (ms: number) => `${Math.floor(ms/60000)}:${String(Math.floor((ms%60000)/1000)).padStart(2,'0')}`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', background: C.bg }}>
      <style>{GCSS}</style>
      {/* 1-on-1 video overlay */}
      {videoCall && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 900, background: '#000', display: 'flex', flexDirection: 'column' }}>
          <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
            {videoError ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#ef4444', fontSize: 14 }}>⚠️ {videoError}</div>
            ) : (
              <VideoGrid streams={streams} />
            )}
            <div style={{ position: 'absolute', top: 'calc(16px + env(safe-area-inset-top))', left: 0, right: 0, textAlign: 'center' }}>
              <div style={{ display: 'inline-block', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', borderRadius: 20, padding: '6px 14px', fontSize: 13, fontWeight: 700, color: '#fff' }}>
                {other.emoji} {other.name}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 16, padding: '20px 0 32px', justifyContent: 'center', background: '#000' }}>
            <button onClick={toggleMic} style={{ width: 52, height: 52, borderRadius: '50%', background: micOn ? C.surf3 : '#ef4444', border: 'none', color: '#fff', fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{micOn ? '🎙️' : '🔇'}</button>
            <button onClick={toggleCam} style={{ width: 52, height: 52, borderRadius: '50%', background: camOn ? C.surf3 : '#ef4444', border: 'none', color: '#fff', fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{camOn ? '📹' : '🚫'}</button>
            <button onClick={() => setVideoCall(false)} style={{ width: 52, height: 52, borderRadius: '50%', background: '#ef4444', border: 'none', color: '#fff', fontSize: 22, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 'calc(8px + env(safe-area-inset-top)) 16px 8px', background: C.surface, borderBottom: `1px solid ${C.border}` }}>
        <NavButton kind="back" label="Go back" onClick={onBack} />
        <EnlargeablePhoto person={other}><Avatar user={other} size={36} /></EnlargeablePhoto>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{other.name}</div>
          <div style={{ fontSize: 11, color: other.online ? C.green : C.dim }}>{other.online ? 'Online' : 'Offline'}</div>
        </div>
        {videoAllowed && <button
          aria-label="Start video call"
          onClick={() => setVideoCall(v => !v)}
          style={{ width: 36, height: 36, borderRadius: 10, background: videoCall ? C.accent : C.surf2, border: `1px solid ${videoCall ? C.accent : C.border2}`, color: videoCall ? '#fff' : C.muted, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >📹</button>}
        <button
          aria-label={`Report or block ${other.name}`}
          onClick={() => setSafetyOpen(true)}
          style={{ width: 36, height: 36, borderRadius: 10, background: C.surf2, border: `1px solid ${C.border2}`, color: C.muted, fontSize: 18, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        ><span aria-hidden="true">⋯</span></button>
      </div>
      {safetyOpen && (
        <SafetySheet theme={SFT} myId={myId} target={{ id: other.id, name: other.name }} onClose={() => setSafetyOpen(false)}
          context="Reported from a 1:1 chat"
          hint="Chats are end-to-end encrypted, so our moderators can't read this one. Tell us what happened in the details."
          onBlock={id => { onBlock(id); onBack() }} />
      )}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {messages.length === 0 && <div style={{ textAlign: 'center', color: C.dim, fontSize: 13, marginTop: 40 }}><div style={{ fontSize: 30, marginBottom: 8 }}>💬</div>Say something, or send a 🍑 sticker.</div>}
        <div style={{ textAlign: 'center', fontSize: 11, color: C.dim, margin: '4px 0 10px' }}>🔒 Messages, photos and voice notes are end-to-end encrypted. Only you two can read them.</div>
        {messages.map(msg => {
          const mine = msg.sender_id === myId
          if (msg.game) return (
            <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start' }}>
              <TodCard prompt={msg.game} fallback={msg.content ?? ''} mine={mine} onReply={() => setShowGame(true)} theme={TT} />
              {mine && <div style={{ fontSize: 10, color: msg.read_at ? C.green : C.dim, marginTop: 2, marginRight: 4 }}>{msg.read_at ? '✓✓ Read' : '✓ Sent'}</div>}
            </div>
          )
          if (isStickerUrl(msg.media_url) && !msg.content) return (
            <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start' }}>
              <img src={msg.media_url!} alt="Sticker" style={{ width: 128, height: 128, objectFit: 'contain', filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.4))' }} />
              {mine && <div style={{ fontSize: 10, color: msg.read_at ? C.green : C.dim, marginTop: 2, marginRight: 4 }}>{msg.read_at ? '✓✓ Read' : '✓ Sent'}</div>}
            </div>
          )
          return (
            <div key={msg.id} style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start' }}>
              <div style={{ maxWidth: '72%', background: mine ? C.accent : C.surf2, borderRadius: mine ? '16px 16px 4px 16px' : '16px 16px 16px 4px', padding: msg.media_type === 'audio' ? '10px 14px' : msg.media_url ? '4px' : '10px 14px', overflow: 'hidden', minWidth: msg.media_type === 'audio' ? 180 : undefined }}>
                {msg.media_type === 'audio' && msg.media_url && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 16 }}>🎙️</span>
                    <audio src={mediaSrc(msg.media_url)} controls style={{ height: 32, flex: 1, accentColor: mine ? '#fff' : C.accent }} />
                  </div>
                )}
                {msg.media_type !== 'audio' && msg.media_url && (() => {
                  const blurred = !!myPrivacy.blur_media && !mine && !revealed.has(msg.id)
                  const media = msg.media_type === 'video'
                    ? <video src={mediaSrc(msg.media_url)} controls={!blurred} style={{ width: '100%', borderRadius: 12, maxHeight: 220, filter: blurred ? 'blur(24px)' : 'none' }} />
                    : <img src={mediaSrc(msg.media_url)} style={{ width: '100%', borderRadius: 12, maxHeight: 220, objectFit: 'cover', display: 'block', filter: blurred ? 'blur(24px)' : 'none' }} alt="" />
                  return blurred
                    ? <button aria-label="Tap to show photo" onClick={() => setRevealed(prev => new Set(prev).add(msg.id))} style={{ position: 'relative', display: 'block', width: '100%', padding: 0, overflow: 'hidden', borderRadius: 12 }}>
                        {media}
                        <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: 13, textShadow: '0 1px 4px #000' }}>👁 Tap to show</span>
                      </button>
                    : media
                })()}
                {msg.content && <div style={{ padding: msg.media_url ? '8px 10px 6px' : '0', fontSize: 14, lineHeight: 1.45 }}>{msg.content}</div>}
              </div>
              {mine && <div style={{ fontSize: 10, color: msg.read_at ? C.green : C.dim, marginTop: 2, marginRight: 4 }}>{msg.read_at ? '✓✓ Read' : '✓ Sent'}</div>}
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>
      {showGame && <TodPicker onSend={sendGame} onClose={() => setShowGame(false)} theme={TT} />}
      {showStickers && <StickerPicker title="Stickers" onPick={sendSticker} onClose={() => setShowStickers(false)} background={C.surf2} border={C.border2} />}

      {/* Voice recording preview */}
      {(recording || audioUrl) && (
        <div style={{ padding: '10px 14px', background: C.surf2, borderTop: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 10 }}>
          {recording ? (
            <>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444', animation: 'pulse 1s infinite' }} />
              <div style={{ flex: 1, fontSize: 13, fontFamily: FONT, color: '#ef4444' }}>Recording {fmtMs(recordingMs)}</div>
              <button onClick={stopRecording} style={{ padding: '6px 14px', borderRadius: 8, background: '#ef4444', color: '#fff', fontWeight: 700, fontSize: 13 }}>Stop</button>
            </>
          ) : audioUrl ? (
            <>
              <span style={{ fontSize: 16 }}>🎙️</span>
              <audio src={audioUrl} controls style={{ height: 32, flex: 1, accentColor: C.accent }} />
              <button onClick={cancelVoice} style={{ color: C.dim, fontSize: 16 }}>✕</button>
            </>
          ) : null}
        </div>
      )}

      {/* Media preview */}
      {previewFile && !recording && !audioUrl && (
        <div style={{ padding: '8px 14px', background: C.surf2, display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 44, height: 44, borderRadius: 8, background: C.surf3, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {previewFile.type.startsWith('image') ? <img src={URL.createObjectURL(previewFile)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" /> : <span style={{ fontSize: 20 }}>🎥</span>}
          </div>
          <div style={{ flex: 1, fontSize: 12, color: C.muted }}>{previewFile.name}</div>
          <button onClick={() => setPreviewFile(null)} style={{ color: C.dim, fontSize: 16 }}>✕</button>
        </div>
      )}

      {notice && <div role="status" style={{ margin: '0 12px 8px', padding: '10px 12px', borderRadius: 12, background: C.surf2, border: `1px solid ${C.border2}`, fontSize: 13, color: C.text }}>{notice}</div>}
      <div style={{ display: 'flex', gap: 8, padding: '10px 12px', background: C.surface, borderTop: `1px solid ${C.border}` }}>
        <input type="file" accept="image/*,video/*" ref={fileRef} style={{ display: 'none' }} onChange={e => {
          const f = e.target.files?.[0]; e.target.value = ''
          if (!f) return
          const tooBig = uploadTooBig(f)
          if (tooBig) { say(tooBig); return }
          setPreviewFile(f)
        }} />
        {!recording && !audioUrl && (
          <>
          <button aria-label="Send a sticker" onClick={() => setShowStickers(true)} style={{ width: 40, height: 40, borderRadius: 10, background: C.surf2, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>🍑</button>
          <button aria-label="Play Truth or Dare" onClick={() => setShowGame(v => !v)} style={{ width: 40, height: 40, borderRadius: 10, background: showGame ? `${C.accent}22` : C.surf2, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>🎲</button>
          <button aria-label="Attach file" onClick={() => fileRef.current?.click()} style={{ width: 40, height: 40, borderRadius: 10, background: C.surf2, color: C.muted, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>📎</button>
          </>
        )}
        {!recording && !audioUrl && !previewFile && (
          <button aria-label={recording ? 'Stop recording' : 'Record voice note'} onClick={recording ? stopRecording : startRecording} style={{ width: 40, height: 40, borderRadius: 10, background: recording ? 'rgba(239,68,68,0.2)' : C.surf2, color: recording ? '#ef4444' : C.muted, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>🎙️</button>
        )}
        {!audioUrl && !recording && (
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()} placeholder="Message…" style={{ flex: 1, minWidth: 0, background: C.surf2, border: `1px solid ${C.border2}`, borderRadius: 10, padding: '10px 14px', color: C.text, fontSize: 14, outline: 'none' }} />
        )}
        {audioUrl && <div style={{ flex: 1 }} />}
        <button aria-label="Send" onClick={send} disabled={uploading || recording} style={{ width: 40, height: 40, borderRadius: 10, background: (input.trim() || audioUrl || previewFile) && !recording ? C.accent : C.surf3, color: '#fff', fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: uploading ? 0.5 : 1 }}>
          <span aria-hidden="true">{uploading ? '⏳' : '↑'}</span>
        </button>
      </div>
    </div>
  )
}

// ─── Matches Screen ───────────────────────────────────────────────────────────
function MatchesScreen({ userId, blockedIds, unread, onOpenChat, onClearUnread, onOpenProfile }: { userId: string; blockedIds: Set<string>; unread: Record<string, number>; onOpenChat: (match: Match, other: Profile) => void; onClearUnread: (matchId: string) => void; onOpenProfile: (p: Profile) => void }) {
  const [allMatches, setMatches] = useState<(Match & { user_a_profile: Profile | null; user_b_profile: Profile | null })[]>([])
  const [allLikers, setLikers] = useState<{ from_user: string; created_at: string; from_profile: Profile | null }[]>([])
  // Chats and likes from people you blocked leave your inbox (they come back if you unblock)
  const [activity, setActivity] = useState<Record<string, LastActivity>>({})
  // Most recent conversation first; chats with no messages yet sort by when they started
  const lastAt = (m: { id: string; created_at: string }) => activity[m.id]?.at ?? m.created_at
  const matches = allMatches.filter(m => !blockedIds.has(m.user_a === userId ? m.user_b : m.user_a))
    .sort((a, b) => lastAt(b).localeCompare(lastAt(a)))
  const likers = allLikers.filter(l => !blockedIds.has(l.from_user))
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    setLoading(true)
    Promise.all([getMatches(userId), getLikesReceived(userId)]).then(([m, l]) => {
      if (m.data) setMatches(m.data)
      if (l.data) setLikers((l.data as unknown as { from_user: string; created_at: string; from_profile: Profile | null }[]).filter(x => x.from_profile))
      setLoading(false)
      if (m.data?.length) getLastActivity(m.data.map((x: { id: string }) => x.id), userId).then(setActivity)
    })
  }, [userId])

  if (loading) return <MatchesSkeleton />

  const sectionLabel: React.CSSProperties = { fontSize: 11, color: C.dim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }

  return (
    <div style={{ padding: 16 }}>
      <TrioInbox theme={TRT} myId={userId} blockedIds={blockedIds} />
      {likers.length > 0 && (
        <div style={{ marginBottom: 22 }}>
          <div style={sectionLabel}>🔥 Liked you · {likers.length}</div>
          <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 4, scrollbarWidth: 'none' }}>
            {likers.map(l => (
              <button key={l.from_user} onClick={() => onOpenProfile(l.from_profile!)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 64 }}>
                <Avatar user={l.from_profile!} size={56} />
                <span style={{ fontSize: 11, color: C.muted, maxWidth: 64, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.from_profile!.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={sectionLabel}>💬 Messages</div>
      {matches.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 32, color: C.dim }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>💬</div>
          <div style={{ fontSize: 14 }}>No conversations yet.</div>
          <div style={{ fontSize: 12, marginTop: 6 }}>Open anyone's profile and tap Message to start one.</div>
        </div>
      ) : matches.map(m => {
        const other = m.user_a === userId ? m.user_b_profile : m.user_a_profile
        if (!other) return null
        return (
          <div key={m.id} onClick={() => { onOpenChat(m, other); onClearUnread(m.id) }} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${C.border}`, cursor: 'pointer' }}>
            <div style={{ position: 'relative' }}>
              <Avatar user={other} size={48} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{other.name}</div>
              <div style={{ fontSize: 12, color: unread[m.id] ? C.text : C.dim, fontWeight: unread[m.id] ? 700 : 400, marginTop: 2 }}>
                {unread[m.id] ? 'New message' : activity[m.id] ? (activity[m.id].fromMe ? 'You sent a message' : `${other.name} sent a message`) : 'Say hi 👋'}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
              <span style={{ fontSize: 11, color: unread[m.id] ? C.accent : C.dim }}>{shortAgo(lastAt(m))}</span>
              {unread[m.id] ? <span aria-label={`${unread[m.id]} unread`} style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, background: C.accent, color: '#fff', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{unread[m.id]}</span> : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Photo Upload Step ────────────────────────────────────────────────────────
// ─── Media Upload (Photo + Video) ────────────────────────────────────────────
function MediaUploadStep({ photoUrl, videoUrl, color, emoji, onPhoto, onVideo }: {
  photoUrl: string | null; videoUrl: string | null; color: string; emoji: string;
  onPhoto: (url: string) => void; onVideo: (url: string) => void
}) {
  const [tab, setTab] = useState<'photo'|'video'>('photo')
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [err, setErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const isPhoto = tab === 'photo'
  const currentUrl = isPhoto ? photoUrl : videoUrl
  const maxMB = MAX_UPLOAD_MB

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const tooBig = uploadTooBig(file)
    if (tooBig) { setErr(tooBig); e.target.value = ''; return }
    setUploading(true); setErr(''); setProgress(0)

    // Simulate progress (uploadMedia is single-shot, no real progress API)
    const ticker = setInterval(() => setProgress(p => Math.min(p + 15, 85)), 200)

    const uid = await ensureUserId()
    if (!uid) { clearInterval(ticker); setUploading(false); setErr("Couldn't start your session. Check your connection."); return }
    const path = `${uid}/profile/${Date.now()}_${file.name.replace(/[^a-z0-9.]/gi, '_')}`
    const { url, error } = await uploadMedia(file, path)
    clearInterval(ticker); setProgress(100)

    if (error || !url) { console.error('[media] upload failed', error); setErr(uploadErrorMessage(error, isPhoto ? 'photo' : 'video')); setUploading(false); setProgress(0); e.target.value = ''; return }
    if (isPhoto) onPhoto(url); else onVideo(url)
    setUploading(false)
    setTimeout(() => setProgress(0), 800)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      {/* Tab switch */}
      <div style={{ display: 'flex', background: C.surf3, borderRadius: 12, padding: 3, gap: 2 }}>
        {(['photo', 'video'] as const).map(t => (
          <button key={t} onClick={() => { setTab(t); setErr('') }} style={{ padding: '7px 20px', borderRadius: 10, background: tab === t ? C.accent : 'transparent', color: tab === t ? '#fff' : C.dim, fontWeight: tab === t ? 700 : 400, fontSize: 13, transition: 'all 0.15s' }}>
            {t === 'photo' ? '📷 Photo' : '🎬 Video'}
          </button>
        ))}
      </div>

      {/* Preview area */}
      <div onClick={() => !uploading && fileRef.current?.click()} style={{ width: 160, height: 160, borderRadius: isPhoto ? '50%' : 16, background: `linear-gradient(135deg, ${color}22, ${color}11)`, border: `3px dashed ${currentUrl ? color : C.border2}`, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', overflow: 'hidden', position: 'relative' }}>
        {uploading ? (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>⏳</div>
            <div style={{ width: 80, height: 4, background: C.surf3, borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ width: `${progress}%`, height: '100%', background: C.accent, transition: 'width 0.2s', borderRadius: 2 }} />
            </div>
          </div>
        ) : currentUrl ? (
          isPhoto
            ? <MediaImg src={currentUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="Profile photo" />
            : <MediaVideo src={currentUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} autoPlay muted loop playsInline />
        ) : (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 4 }}>{isPhoto ? emoji : '🎬'}</div>
            <div style={{ fontSize: 11, color: C.dim }}>Tap to {isPhoto ? 'add photo' : 'add video'}</div>
            <div style={{ fontSize: 10, color: C.dim, marginTop: 2 }}>max {maxMB}MB</div>
          </div>
        )}
        {currentUrl && !uploading && (
          <div style={{ position: 'absolute', bottom: 6, right: 6, background: C.green, borderRadius: '50%', width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>✓</div>
        )}
      </div>

      <input ref={fileRef} type="file"
        accept={isPhoto ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/webm,video/mov,video/quicktime'}
        style={{ display: 'none' }} onChange={handleFile} />

      {err && <div style={{ color: '#ef4444', fontSize: 12 }}>{err}</div>}
      {!currentUrl && <div style={{ color: C.dim, fontSize: 12 }}>Optional — skip and add later</div>}
      {isPhoto && videoUrl && <div style={{ fontSize: 11, color: C.muted }}>🎬 Video also set</div>}
      {!isPhoto && photoUrl && <div style={{ fontSize: 11, color: C.muted }}>📷 Photo also set</div>}
    </div>
  )
}



// ─── Nearby fetch ─────────────────────────────────────────────────────────────
type NearbyProfile = Profile & { distance_meters?: number }
// Widen the search until someone real shows up, so sparse areas don't fall straight to seed profiles.
const NEARBY_RADII_M = [5_000, 25_000, 80_000]
async function fetchNearbyWidening(lat: number, lng: number, selfId: string): Promise<NearbyProfile[]> {
  for (const radius of NEARBY_RADII_M) {
    const { data, error } = await getNearbyUsers(lat, lng, radius)
    if (error) { console.error('[nearby] fetch failed', error); return [] }
    const others = ((data ?? []) as NearbyProfile[]).filter(p => p.id !== selfId)
    if (others.length > 0) return others
  }
  return []
}

// ─── Splash ───────────────────────────────────────────────────────────────────
// Shown while the session and profile resolve, so returning users never see onboarding flash.
const SPLASH_CSS = `
@keyframes he-logo-in { from { opacity: 0; transform: scale(0.92) } to { opacity: 1; transform: scale(1) } }
@keyframes he-glow { 0%,100% { opacity: 0.35; transform: scale(0.95) } 50% { opacity: 0.7; transform: scale(1.05) } }
@keyframes he-drip { 0% { transform: scaleY(0); opacity: 0 } 25% { opacity: 1 } 100% { transform: scaleY(1); opacity: 1 } }
@keyframes he-fade { from { opacity: 0; letter-spacing: 0.9em } to { opacity: 0.55; letter-spacing: 0.6em } }
@media (prefers-reduced-motion: reduce) { .he-splash * { animation: none !important; opacity: 1 !important } }
`
const DRIPS = [{ x: 18, h: 44 }, { x: 34, h: 26 }, { x: 50, h: 38 }, { x: 66, h: 52 }, { x: 82, h: 22 }]

function Splash() {
  return (
    <div className="he-splash" role="status" aria-label="Loading Hole Eaters" style={{ position: 'fixed', inset: 0, background: '#000', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
      <style>{SPLASH_CSS}</style>
      <div style={{ position: 'relative', width: 240 }}>
        {/* Glow sits behind the image: a filter on the image itself would outline its black square */}
        <div aria-hidden style={{ position: 'absolute', inset: '-20%', background: 'radial-gradient(closest-side, rgba(255,77,109,0.22), transparent)', animation: 'he-glow 2.4s ease-in-out infinite' }} />
        <img src="/brand/logo.webp" alt="" width={240} style={{ position: 'relative', display: 'block', height: 'auto', mixBlendMode: 'lighten', animation: 'he-logo-in 0.6s cubic-bezier(.2,.8,.2,1) both' }} />
      </div>
      <div aria-hidden style={{ position: 'relative', width: 200, height: 64, marginTop: 6 }}>
        {DRIPS.map((d, i) => (
          <div key={i} style={{ position: 'absolute', left: `${d.x}%`, top: 0, width: 8, marginLeft: -4, height: d.h, transformOrigin: 'top', animation: `he-drip 0.8s ease-in ${0.3 + i * 0.1}s both` }}>
            <div style={{ width: 8, height: '100%', borderRadius: 4, background: 'linear-gradient(#f1e8d6, #e4d7bd)' }} />
            <div style={{ width: 12, height: 12, marginLeft: -2, marginTop: -6, borderRadius: '50%', background: '#e4d7bd' }} />
          </div>
        ))}
      </div>
      <div style={{ marginTop: 18, color: '#f1e8d6', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, textTransform: 'uppercase', animation: 'he-fade 0.9s ease-out 0.7s both' }}>Taste everything</div>
    </div>
  )
}

// ─── Onboarding ───────────────────────────────────────────────────────────────
// Two screens, then the map: who you are (18+) and location. Everything else (role, stats, photo,
// bio…) is asked later from FinishProfileNudge → ProfileEditor, after the person has seen value.
// Styled with the Velvet Room tokens so it reads as the same product as the landing page.
const OB_CSS = `
.he-ob input { width: 100%; min-height: 50px; padding: 0 14px; border-radius: 2px; outline: none;
  background: rgba(9,6,8,.6); border: 1px solid ${V.hairline}; color: ${V.ivory}; font: 400 16px ${VF.ui}; }
.he-ob input:focus { border-color: ${V.brass}; }
.he-ob input::placeholder { color: rgba(239,230,218,.32); }
.he-ob-btn { width: 100%; min-height: 52px; border-radius: 2px; border: 1px solid transparent; cursor: pointer;
  font: 700 13px/1 ${VF.ui}; letter-spacing: .16em; text-transform: uppercase; transition: background .2s, opacity .2s; }
.he-ob-btn--ember { background: ${V.ember}; color: #fff; box-shadow: 0 10px 34px rgba(178,43,68,.35); }
.he-ob-btn--ember:disabled { background: ${V.velvet2}; color: ${V.smoke}; box-shadow: none; cursor: default; }
.he-ob-link { display: block; min-height: 44px; margin: 10px auto 0; padding: 0 12px; background: none; border: 0; cursor: pointer;
  color: ${V.smoke}; font: 400 14px ${VF.ui}; }
.he-ob-link b { color: ${V.brassUp}; font-weight: 700; }
@keyframes he-ob-in { from { opacity: 0; transform: translateY(10px) } }
.he-ob-step { animation: he-ob-in .45s cubic-bezier(.22,1,.36,1) both; }
@media (prefers-reduced-motion: reduce) { .he-ob-step { animation: none } }
`

function Onboarding({ onComplete, onSignIn }: { onComplete: (p: Partial<Profile>) => Promise<string | null>; onSignIn: () => void }) {
  const [step, setStep] = useState<0 | 1>(0)
  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [busy, setBusy] = useState(false)
  const [saveErr, setSaveErr] = useState('')
  const identityValid = name.trim().length > 0 && Number(age) >= 18 && Number(age) < 100

  const finish = async (withLocation: boolean) => {
    if (busy) return
    setBusy(true); setSaveErr('')
    if (withLocation) { clearLocationDeferred(); await requestLocationOnce() } else deferLocation()
    const err = await onComplete({ name: name.trim(), age: Number(age) })
    setBusy(false)
    if (err) setSaveErr(err)
  }

  const label: React.CSSProperties = { ...VT_LABEL, display: 'block', marginBottom: 8 }
  return (
    <div className="he-ob" style={{ minHeight: '100dvh', background: `radial-gradient(90vw 60vh at 10% -10%, rgba(178,43,68,.22), transparent 62%), ${V.ink}`, color: V.ivory, fontFamily: VF.ui, display: 'flex', justifyContent: 'center', padding: 'max(24px, env(safe-area-inset-top)) 22px calc(24px + env(safe-area-inset-bottom))' }}>
      <style>{OB_CSS}</style>
      <div style={{ width: '100%', maxWidth: 400, marginTop: 8 }}>
        <img src="/brand/logo.webp" alt="Hole Eaters" width={step === 0 ? 132 : 88} style={{ display: 'block', margin: '0 auto 18px', height: 'auto', mixBlendMode: 'lighten', transition: 'width .3s' }} />
        <div aria-label={`Step ${step + 1} of 2`} style={{ display: 'flex', gap: 6, marginBottom: 28 }}>
          {[0, 1].map(i => <div key={i} style={{ flex: 1, height: 2, background: i <= step ? V.emberUp : V.velvet2, transition: 'background .3s' }} />)}
        </div>

        {step === 0 ? (
          <div className="he-ob-step" key="who">
            <div style={{ ...VT_LABEL, marginBottom: 10 }}>After hours · 18+</div>
            <h1 style={{ fontFamily: VF.display, fontWeight: 900, fontSize: 34, lineHeight: 1, letterSpacing: '-0.02em', margin: '0 0 24px' }}>What do they<br /><em style={{ fontWeight: 500, color: V.emberUp }}>call you?</em></h1>
            <label style={label} htmlFor="ob-name">Name or handle</label>
            <input id="ob-name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name or handle" autoComplete="nickname" maxLength={40} />
            <label style={{ ...label, marginTop: 16 }} htmlFor="ob-age">Age</label>
            <input id="ob-age" value={age} onChange={e => setAge(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="Age (18+)" type="number" inputMode="numeric" />
            {age !== '' && Number(age) < 18 && <div role="alert" style={{ marginTop: 8, fontSize: 13, color: V.emberUp }}>Hole Eaters is for adults 18 and over.</div>}
            <p style={{ fontSize: 13, color: V.smoke, lineHeight: 1.55, margin: '16px 0 22px' }}>
              Hole Eaters is for everyone 18 and over. By continuing you confirm you&rsquo;re 18+ and agree to our <a href="/terms" target="_blank" rel="noopener" style={{ color: V.brassUp }}>Terms</a> and <a href="/privacy" target="_blank" rel="noopener" style={{ color: V.brassUp }}>Privacy Policy</a>.
            </p>
            <button className="he-ob-btn he-ob-btn--ember" disabled={!identityValid} onClick={() => identityValid && setStep(1)}>I&rsquo;m 18+ — let me in</button>
            <button className="he-ob-link" onClick={onSignIn}>Already have an account? <b>Sign in</b></button>
          </div>
        ) : (
          <div className="he-ob-step" key="where">
            <div style={{ ...VT_LABEL, marginBottom: 10 }}>Last step</div>
            <h1 style={{ fontFamily: VF.display, fontWeight: 900, fontSize: 34, lineHeight: 1, letterSpacing: '-0.02em', margin: '0 0 16px' }}>See who&rsquo;s<br /><em style={{ fontWeight: 500, color: V.emberUp }}>around you.</em></h1>
            <p style={{ fontSize: 15, color: V.smoke, lineHeight: 1.55, margin: '0 0 12px' }}>
              Your exact spot is never shown. Others see a rough distance, and only when you&rsquo;re not in Ghost Mode.
            </p>
            <p style={{ fontSize: 13, color: V.whisper, lineHeight: 1.5, margin: '0 0 24px' }}>Your phone will ask next. Tap <b style={{ color: V.ivory }}>Allow</b> to fill the map.</p>
            {saveErr && <div role="alert" style={{ color: V.emberUp, fontSize: 13, margin: '0 0 12px' }}>{saveErr}</div>}
            <button className="he-ob-btn he-ob-btn--ember" disabled={busy} onClick={() => finish(true)}>{busy ? 'Opening the map…' : saveErr ? 'Try again' : 'Turn on location'}</button>
            <button className="he-ob-link" disabled={busy} onClick={() => finish(false)}>Not now — look around first</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── FEATURE: PULSE ROOM ──────────────────────────────────────────────────────

// ─── Street View Modal ────────────────────────────────────────────────────────
function StreetViewModal({ lat, lng, onClose }: { lat: number; lng: number; onClose: () => void }) {
  useBackClose(onClose)
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined
  const embedSrc = apiKey
    ? `https://www.google.com/maps/embed/v1/streetview?key=${apiKey}&location=${lat},${lng}&heading=0&pitch=0&fov=90`
    : null
  const mapsUrl = `https://maps.google.com/maps?q=&layer=c&cbll=${lat},${lng}&cbp=12,0,0,0,0&z=17`

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 200, background: C.bg, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: C.surface, borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
        <NavButton kind="back" label="Close street view" onClick={onClose} />
        <span style={{ fontWeight: 700, fontSize: 15 }}>📷 Street View</span>
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 'auto', fontSize: 12, color: C.accent, textDecoration: 'none', background: `${C.accent}22`, padding: '5px 10px', borderRadius: 8, border: `1px solid ${C.accent}44` }}>
          Open in Maps ↗
        </a>
      </div>
      {embedSrc ? (
        <iframe src={embedSrc} style={{ flex: 1, border: 'none' }} allowFullScreen title="Street View" />
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, padding: 32 }}>
          <div style={{ fontSize: 48 }}>📷</div>
          <div style={{ color: C.text, fontWeight: 700, fontSize: 17 }}>Street View</div>
          <div style={{ color: C.dim, fontSize: 13, textAlign: 'center', lineHeight: 1.6 }}>
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </div>
          <a href={mapsUrl} target="_blank" rel="noopener noreferrer" style={{ background: C.accent, color: '#fff', padding: '12px 24px', borderRadius: 12, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>
            🗺️ Open Google Street View
          </a>
          <div style={{ color: C.dim, fontSize: 11, textAlign: 'center' }}>
            Set VITE_GOOGLE_MAPS_KEY to embed inline
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Pulse Room Create Modal ──────────────────────────────────────────────────
function PulseRoomCreateModal({ myProfile, onConfirm, onCancel }: {
  myProfile: Partial<Profile>
  onConfirm: (name: string, color: string) => void
  onCancel: () => void
}) {
  useBackClose(onCancel)
  const [name, setName] = useState(`${myProfile.name ?? 'My'}'s Room`)
  const [color, setColor] = useState(C.accent)
  const roomColors = [C.accent, C.purple, C.orange, '#06b6d4', '#10b981', '#ec4899']

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', zIndex: 300, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={onCancel}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, background: C.surface, borderRadius: '24px 24px 0 0', padding: '24px 20px 48px', animation: 'slideUp 0.25s ease' }}>
        <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: C.dim, letterSpacing: 1, marginBottom: 20, fontFamily: FONT }}>START A PULSE ROOM</div>
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          maxLength={30}
          placeholder="Room name…"
          autoFocus
          style={{ width: '100%', background: C.surf2, border: `1px solid ${C.border2}`, borderRadius: 12, padding: '12px 14px', color: C.text, fontSize: 15, marginBottom: 16, outline: 'none' }}
        />
        <div style={{ fontSize: 12, color: C.dim, marginBottom: 10, fontFamily: FONT }}>Room color</div>
        <div style={{ display: 'flex', gap: 10, marginBottom: 28 }}>
          {roomColors.map(c => (
            <button key={c} onClick={() => setColor(c)} style={{ width: 36, height: 36, borderRadius: '50%', background: c, border: `3px solid ${color === c ? '#fff' : 'transparent'}`, transition: 'border 0.15s', flexShrink: 0 }} />
          ))}
        </div>
        <button
          onClick={() => name.trim() && onConfirm(name.trim(), color)}
          disabled={!name.trim()}
          style={{ width: '100%', background: name.trim() ? `linear-gradient(135deg, ${color}, ${C.purple})` : C.surf3, borderRadius: 14, padding: '14px', color: '#fff', fontWeight: 700, fontSize: 15, marginBottom: 12, opacity: name.trim() ? 1 : 0.5 }}
        >
          📡 Start Room
        </button>
        <button onClick={onCancel} style={{ width: '100%', background: 'transparent', color: C.dim, padding: '12px', fontSize: 14 }}>
          Cancel
        </button>
      </div>
    </div>
  )
}

// ─── WebRTC Video Chat (Pulse Rooms) ─────────────────────────────────────────
function VideoGrid({ streams }: { streams: { id: string; stream: MediaStream; name: string; emoji: string; color: string }[] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: streams.length === 1 ? '1fr' : '1fr 1fr', gap: 4, padding: 4, background: '#000', maxHeight: 240, minHeight: 120 }}>
      {streams.map(({ id, stream, name, emoji, color }) => (
        <div key={id} style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', background: '#111', aspectRatio: '4/3' }}>
          <VideoTile stream={stream} />
          <div style={{ position: 'absolute', bottom: 4, left: 6, fontSize: 10, color: '#fff', background: 'rgba(0,0,0,0.6)', borderRadius: 4, padding: '2px 6px', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>{emoji}</span><span style={{ color }}>{name}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function VideoTile({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (ref.current) { ref.current.srcObject = stream }
  }, [stream])
  return <video ref={ref} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
}

// ─── Pulse Room video signaling payloads (sent over a Supabase Realtime broadcast channel) ─
type PeerMeta = { name: string; emoji: string; color: string }
type JoinPayload = { id: string; meta: PeerMeta }
type OfferPayload = { from: string; to: string; sdp: RTCSessionDescriptionInit; meta?: Partial<PeerMeta> }
type AnswerPayload = { from: string; to: string; sdp: RTCSessionDescriptionInit }
type IcePayload = { from: string; to: string; candidate: RTCIceCandidateInit }
type LeavePayload = { id: string }

function useWebRTC(roomId: string, myProfile: Partial<Profile>, enabled: boolean) {
  const [streams, setStreams] = useState<{ id: string; stream: MediaStream; name: string; emoji: string; color: string }[]>([])
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [micOn, setMicOn] = useState(true)
  const [camOn, setCamOn] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const peers = useRef<Map<string, RTCPeerConnection>>(new Map())
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)

  const myId = myProfile.id ?? 'anon'
  const myMeta = { name: myProfile.name ?? 'Guest', emoji: myProfile.emoji ?? '🔥', color: myProfile.color ?? '#ff4444' }

  const createPeer = (targetId: string, stream: MediaStream, polite: boolean): RTCPeerConnection => {
    const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined
    const turnUser = import.meta.env.VITE_TURN_USERNAME as string | undefined
    const turnCred = import.meta.env.VITE_TURN_CREDENTIAL as string | undefined
    const iceServers: RTCIceServer[] = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      // Free open relay TURN — covers symmetric NATs
      { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
      ...(turnUrl && turnUser && turnCred ? [{ urls: turnUrl, username: turnUser, credential: turnCred }] : []),
    ]
    const pc = new RTCPeerConnection({ iceServers })
    stream.getTracks().forEach(t => pc.addTrack(t, stream))

    pc.ontrack = (e) => {
      const remote = e.streams[0]
      setStreams(prev => prev.some(s => s.id === targetId) ? prev : [...prev, { id: targetId, stream: remote, name: '...', emoji: '👤', color: '#888' }])
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        channelRef.current?.send({ type: 'broadcast', event: 'ice', payload: { from: myId, to: targetId, candidate: e.candidate } })
      }
    }

    pc.onnegotiationneeded = async () => {
      if (!polite) return
      try {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        channelRef.current?.send({ type: 'broadcast', event: 'offer', payload: { from: myId, to: targetId, sdp: pc.localDescription, meta: myMeta } })
      } catch { /* renegotiation race (peer already left/closed) — the leave/offer handlers clean up the connection */ }
    }

    peers.current.set(targetId, pc)
    return pc
  }

  useEffect(() => {
    if (!enabled) return
    let stream: MediaStream

    const init = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 320, height: 240 }, audio: true })
        setLocalStream(stream)
        setStreams([{ id: myId, stream, name: myMeta.name, emoji: myMeta.emoji, color: myMeta.color }])

        const channel = supabase.channel(`pulse-video-${roomId}`, { config: { broadcast: { self: false } } })
        channelRef.current = channel

        channel
          .on('broadcast', { event: 'join' }, ({ payload }: { payload: JoinPayload }) => {
            if (payload.id === myId) return
            // They joined — we (polite) send offer
            const pc = createPeer(payload.id, stream, true)
            setStreams(prev => prev.some(s => s.id === payload.id) ? prev.map(s => s.id === payload.id ? { ...s, name: payload.meta.name, emoji: payload.meta.emoji, color: payload.meta.color } : s) : prev)
            pc.onnegotiationneeded?.(new Event('negotiationneeded'))
          })
          .on('broadcast', { event: 'offer' }, async ({ payload }: { payload: OfferPayload }) => {
            if (payload.to !== myId) return
            let pc = peers.current.get(payload.from)
            if (!pc) pc = createPeer(payload.from, stream, false)
            setStreams(prev => prev.some(s => s.id === payload.from) ? prev.map(s => s.id === payload.from ? { ...s, name: payload.meta?.name ?? s.name, emoji: payload.meta?.emoji ?? s.emoji, color: payload.meta?.color ?? s.color } : s) : [...prev, { id: payload.from, stream: new MediaStream(), name: payload.meta?.name ?? '...', emoji: payload.meta?.emoji ?? '👤', color: payload.meta?.color ?? '#888' }])
            await pc.setRemoteDescription(payload.sdp)
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            channel.send({ type: 'broadcast', event: 'answer', payload: { from: myId, to: payload.from, sdp: pc.localDescription } })
          })
          .on('broadcast', { event: 'answer' }, async ({ payload }: { payload: AnswerPayload }) => {
            if (payload.to !== myId) return
            const pc = peers.current.get(payload.from)
            if (pc && pc.signalingState !== 'stable') await pc.setRemoteDescription(payload.sdp)
          })
          .on('broadcast', { event: 'ice' }, async ({ payload }: { payload: IcePayload }) => {
            if (payload.to !== myId) return
            const pc = peers.current.get(payload.from)
            if (pc) await pc.addIceCandidate(payload.candidate).catch(() => {})
          })
          .on('broadcast', { event: 'leave' }, ({ payload }: { payload: LeavePayload }) => {
            peers.current.get(payload.id)?.close()
            peers.current.delete(payload.id)
            setStreams(prev => prev.filter(s => s.id !== payload.id))
          })
          .subscribe(() => {
            channel.send({ type: 'broadcast', event: 'join', payload: { id: myId, meta: myMeta } })
          })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Camera/mic denied')
      }
    }

    init()

    return () => {
      channelRef.current?.send({ type: 'broadcast', event: 'leave', payload: { id: myId } })
      channelRef.current?.unsubscribe()
      peers.current.forEach(pc => pc.close())
      peers.current.clear()
      stream?.getTracks().forEach(t => t.stop())
      setLocalStream(null)
      setStreams([])
    }
  }, [enabled, roomId])

  const toggleMic = () => {
    localStream?.getAudioTracks().forEach(t => { t.enabled = !t.enabled })
    setMicOn(p => !p)
  }

  const toggleCam = () => {
    localStream?.getVideoTracks().forEach(t => { t.enabled = !t.enabled })
    setCamOn(p => !p)
  }

  return { streams, localStream, micOn, camOn, toggleMic, toggleCam, error }
}

function PulseRoomOverlay({ room, myProfile, onClose, onSend, blockedIds, onBlock }: { room: PulseRoom; myProfile: Partial<Profile>; onClose: () => void; onSend: (text: string) => void; blockedIds: Set<string>; onBlock: (id: string) => void }) {
  const [input, setInput] = useState('')
  // The server stops sending a blocked person's messages; this hides them at once instead of at the next refresh
  const roomMessages = room.messages.filter(m => !blockedIds.has(m.senderId))
  const [safety, setSafety] = useState<(SafetyTarget & { said: string }) | null>(null)
  const canReport = !!myProfile.id && myProfile.id !== 'anon'
  const [timeLeft, setTimeLeft] = useState(0)
  const [videoOn, setVideoOn] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { streams, micOn, camOn, toggleMic, toggleCam, error: videoError } = useWebRTC(room.id, myProfile, videoOn)
  const canSend = input.trim().length > 0

  // Unmounting tears down WebRTC, so closing mid-call needs a second tap; disarms after 3s.
  const requestClose = () => (videoOn && !confirmClose ? setConfirmClose(true) : onClose())
  useBackClose(requestClose)
  useEffect(() => {
    if (!confirmClose) return
    const id = setTimeout(() => setConfirmClose(false), 3000)
    return () => clearTimeout(id)
  }, [confirmClose])

  useEffect(() => {
    const tick = () => setTimeLeft(Math.max(0, room.expiresAt - Date.now()))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [room.expiresAt])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [roomMessages.length])

  const fmt = (ms: number) => {
    const s = Math.floor(ms / 1000)
    const m = Math.floor(s / 60)
    const sec = s % 60
    return `${m}:${sec.toString().padStart(2, '0')}`
  }

  const pct = Math.min(100, Math.max(0, (timeLeft / PULSE_TTL) * 100)) // night rooms run longer than an hour

  const send = () => {
    if (!input.trim()) return
    onSend(input.trim())
    setInput('')
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 600, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)' }} onClick={requestClose} />
      <div style={{ position: 'relative', background: C.surf2, borderRadius: '24px 24px 0 0', animation: 'slideUp 0.3s ease', maxHeight: '82vh', display: 'flex', flexDirection: 'column' }}>
        {/* Countdown bar */}
        <div style={{ height: 3, background: C.surf3, borderRadius: '24px 24px 0 0', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${pct}%`, background: `linear-gradient(90deg, ${C.accent}, ${C.purple})`, transition: 'width 1s linear' }} />
        </div>

        {/* Header */}
        <div style={{ padding: '16px 20px 12px', borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: C.accent, animation: 'pulse 1s infinite' }} />
            <div style={{ fontWeight: 800, fontSize: 15 }}>{room.name}</div>
            {/* Labeled close: a lone ✕ beside the countdown read as "dismiss timer".
                Closing only hides the sheet (room stays joined), so confirm only when it would drop a live video call. */}
            <button
              onClick={requestClose}
              aria-label={confirmClose ? 'Confirm end video and close room' : 'Close room'}
              style={{ marginLeft: 'auto', minHeight: 44, padding: '0 14px', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, background: confirmClose ? C.accent : 'transparent', color: confirmClose ? C.bg : C.muted, border: `1px solid ${confirmClose ? C.accent : C.border2}`, transition: 'all 0.15s' }}
            >
              <ChevronDown size={16} strokeWidth={2} aria-hidden />{confirmClose ? 'End video?' : 'Close'}
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontSize: 12, color: C.muted, fontVariantNumeric: 'tabular-nums' }}>
              {room.memberIds.length} in room · <time role="timer" aria-label={`${fmt(timeLeft)} remaining`} style={{ color: timeLeft < 300000 ? '#ef4444' : C.muted, fontFamily: FONT }}>{fmt(timeLeft)}</time> left
            </span>
            {/* Primary CTA: filled accent, dark label (≈6.2:1) — white on #ff4d6d fails AA. */}
            <button onClick={() => setVideoOn(v => !v)} aria-pressed={videoOn} style={{ minHeight: 44, padding: '0 16px', borderRadius: 12, fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8, background: videoOn ? 'transparent' : C.accent, color: videoOn ? C.accent : C.bg, border: `1.5px solid ${C.accent}`, flexShrink: 0, transition: 'all 0.15s' }}>
              {videoOn ? <VideoOff size={18} strokeWidth={2} aria-hidden /> : <Video size={18} strokeWidth={2} aria-hidden />}
              {videoOn ? 'Leave video' : 'Join video'}
            </button>
          </div>
        </div>

        {/* Video grid */}
        {videoOn && (
          <div style={{ flexShrink: 0 }}>
            {videoError ? (
              <div style={{ padding: '12px 16px', background: '#1a0a0a', fontSize: 12, color: '#ef4444', textAlign: 'center' }}>⚠️ {videoError}</div>
            ) : (
              <VideoGrid streams={streams} />
            )}
            <div style={{ display: 'flex', gap: 8, padding: '8px 14px', background: '#000', justifyContent: 'center' }}>
              <button onClick={toggleMic} style={{ width: 36, height: 36, borderRadius: '50%', background: micOn ? C.surf3 : '#ef4444', border: 'none', color: '#fff', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{micOn ? '🎙️' : '🔇'}</button>
              <button onClick={toggleCam} style={{ width: 36, height: 36, borderRadius: '50%', background: camOn ? C.surf3 : '#ef4444', border: 'none', color: '#fff', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{camOn ? '📹' : '🚫'}</button>
              <button onClick={() => setVideoOn(false)} style={{ width: 36, height: 36, borderRadius: '50%', background: '#ef4444', border: 'none', color: '#fff', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
            </div>
          </div>
        )}

        {/* Messages */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 200 }}>
          {roomMessages.length === 0 && (
            <button onClick={() => inputRef.current?.focus()} style={{ margin: 'auto', padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center', cursor: 'text' }}>
              <span aria-hidden style={{ fontSize: 30, marginBottom: 4 }}>📡</span>
              <span style={{ fontSize: 18, fontWeight: 800, color: C.text }}>Room is live.</span>
              <span style={{ fontSize: 14, color: C.muted }}>Be the first — say something.</span>
            </button>
          )}
          {roomMessages.map(msg => {
            const mine = msg.senderId === myProfile.id
            return (
              <div key={msg.id} style={{ display: 'flex', gap: 8, flexDirection: mine ? 'row-reverse' : 'row', alignItems: 'flex-end' }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: `${msg.senderColor}22`, border: `1.5px solid ${msg.senderColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0 }}>{msg.senderEmoji}</div>
                <div style={{ maxWidth: '70%' }}>
                  {!mine && (canReport
                    ? <button onClick={() => setSafety({ id: msg.senderId, name: msg.senderName || 'this member', said: msg.content })} aria-label={`${msg.senderName || 'Member'}: report or block`} style={{ display: 'block', padding: 0, fontSize: 10, color: msg.senderColor, marginBottom: 2, marginLeft: 2, fontWeight: 700 }}>{msg.senderName}</button>
                    : <div style={{ fontSize: 10, color: msg.senderColor, marginBottom: 2, marginLeft: 2, fontWeight: 700 }}>{msg.senderName}</div>)}
                  <div style={{ background: mine ? C.accent : C.surf3, borderRadius: mine ? '14px 14px 4px 14px' : '14px 14px 14px 4px', padding: '9px 13px', fontSize: 14, lineHeight: 1.4 }}>{msg.content}</div>
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>

        {safety && (
          <SafetySheet theme={SFT} myId={myProfile.id!} target={safety} onClose={() => setSafety(null)} onBlock={onBlock}
            context={`Reported from Pulse Room "${room.name.slice(0, 60)}". Their message: "${safety.said.slice(0, 300)}"`} />
        )}

        {/* Input */}
        <form onSubmit={e => { e.preventDefault(); send() }} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px calc(14px + env(safe-area-inset-bottom))', borderTop: `1px solid ${C.border}`, flexShrink: 0 }}>
          {/* 16px font: anything smaller triggers iOS Safari zoom-on-focus. */}
          <input ref={inputRef} value={input} onChange={e => setInput(e.target.value)} placeholder="Message the room…" aria-label="Message the room" enterKeyHint="send" maxLength={1000} style={{ flex: 1, minWidth: 0, minHeight: 44, background: C.surf3, border: `1px solid ${C.border2}`, borderRadius: 22, padding: '0 16px', color: C.text, fontSize: 16, outline: 'none' }} />
          <button type="submit" disabled={!canSend} aria-label="Send message" style={{ width: 44, height: 44, borderRadius: '50%', background: canSend ? C.accent : C.surf3, color: canSend ? C.bg : C.dim, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all 0.15s', cursor: canSend ? 'pointer' : 'default' }}>
            <ArrowUp size={20} strokeWidth={2.5} aria-hidden />
          </button>
        </form>
      </div>
    </div>
  )
}

// ─── FEATURE: GHOST MODE BANNER ───────────────────────────────────────────────
function GhostBanner({ onDisable }: { onDisable: () => void }) {
  return (
    <div style={{ background: 'rgba(100,255,218,0.06)', borderBottom: `1px solid ${C.ghost}22`, padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, animation: 'slideDown 0.3s ease' }}>
      <span style={{ fontSize: 16 }}>👻</span>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.ghost }}>Ghost Mode — invisible on map · chatting as 👻 Ghost</div>
      </div>
      <button onClick={onDisable} style={{ fontSize: 11, color: C.ghost, border: `1px solid ${C.ghost}44`, borderRadius: 8, padding: '4px 9px', fontWeight: 700, flexShrink: 0 }}>Reveal</button>
    </div>
  )
}

// ─── Map Screen ───────────────────────────────────────────────────────────────
// Free OpenStreetMap vector tiles, no API key, so the map loads on every deploy without env setup.
const MAP_STYLE_URL = (import.meta.env.VITE_MAP_STYLE_URL as string | undefined) || 'https://tiles.openfreemap.org/styles/dark'
const MAX_MAP_TRIES = 4
const MAP_LOAD_TIMEOUT_MS = 15000
// Start fetching the map library while the splash screen is up, so it's ready when the map opens.
loadMapLib().catch(() => { /* MapScreen asks again and falls back to the grid if it still fails */ })

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { return false }
}

// Extruded buildings for street view only; the flat overview keeps streets readable in dense areas.
function add3dBuildings(map: maplibregl.Map, visible: boolean) {
  const source = Object.keys(map.getStyle().sources ?? {}).find(k => k === 'openmaptiles')
  if (!source || map.getLayer('3d-buildings')) return
  map.addLayer({
    id: '3d-buildings',
    source,
    'source-layer': 'building',
    type: 'fill-extrusion',
    minzoom: 14,
    layout: { visibility: visible ? 'visible' : 'none' },
    paint: {
      'fill-extrusion-color': '#1a1a2e',
      'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.05, ['coalesce', ['get', 'render_height'], 0]],
      'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.05, ['coalesce', ['get', 'render_min_height'], 0]],
      'fill-extrusion-opacity': 0.8,
    },
  })
}

// Overview: flat map with streets. Street view: tilted 3D buildings.
function setBuildings3d(map: maplibregl.Map, on: boolean) {
  if (map.getLayer('3d-buildings')) map.setLayoutProperty('3d-buildings', 'visibility', on ? 'visible' : 'none')
  if (map.getLayer('building')) map.setLayoutProperty('building', 'visibility', on ? 'none' : 'visible')
}

function MapScreen({ myProfile, nearby, myPos, onMovePin, onSelectUser, isGhost, onOpenPulseRoom, pulseRooms, onCreatePulseRoom, gpsCoords, isPremium, nights = [], onOpenNight, emptyOverlay, spotExtra }: {
  myProfile: Partial<Profile>; nearby: (Profile & { isSeed?: boolean })[]; myPos: { x: number; y: number };
  onMovePin: (p: { x: number; y: number }) => void; onSelectUser: (u: Profile & { isSeed?: boolean }) => void;
  isGhost: boolean; onOpenPulseRoom: (id: string) => void;
  pulseRooms: PulseRoom[]; onCreatePulseRoom: () => void;
  gpsCoords: { lat: number; lng: number } | null; isPremium: boolean;
  /** Nights at spots nearby: drawn as beacons at the spot; a live night's room shows there, not in the ring. */
  nights?: Night[]; onOpenNight?: (n: Night) => void;
  /** The empty-map card; hidden while picking a spot. */
  emptyOverlay?: ReactNode;
  /** Extra content inside a spot's sheet (its nights). `close` closes the sheet. */
  spotExtra?: (spot: Spot, close: () => void) => ReactNode;
}) {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const myMarkerRef = useRef<maplibregl.Marker | null>(null)
  const nearbyMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map())
  const pulseMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map())
  const nightMarkersRef = useRef<maplibregl.Marker[]>([])
  const spotMarkersRef = useRef<maplibregl.Marker[]>([])
  const [mapReady, setMapReady] = useState(false)
  // MapLibre arrives in its own chunk (see lib/mapLib); null until it has loaded
  const [ml, setMl] = useState<MapLib | null>(null)
  // Cruising spots layer
  const [spots, setSpots] = useState<Spot[]>([])
  const [showSpots, setShowSpots] = useState(() => { try { return localStorage.getItem('he_show_spots') !== '0' } catch { return true } })
  const [openSpot, setOpenSpot] = useState<Spot | null>(null)
  const [pickingSpot, setPickingSpot] = useState(false)
  const [addSpotAt, setAddSpotAt] = useState<{ lat: number; lng: number } | null>(null)
  const [spotsHint, setSpotsHint] = useState<string | null>(null)
  // Afterglow layer: anonymous fading traces (components/Afterglow.tsx)
  const [showGlows, setShowGlows] = useState(() => { try { return localStorage.getItem('he_show_glows') !== '0' } catch { return true } })
  const [openGlow, setOpenGlow] = useState<Glow | null>(null)
  const [dropGlowAt, setDropGlowAt] = useState<{ lat: number; lng: number } | null>(null)
  // Grid fallback only when the device has no WebGL or the map failed MAX_MAP_TRIES times
  const [mapFailed, setMapFailed] = useState(() => !hasWebGL())
  const triesRef = useRef(0)
  // Bumped when iOS drops the WebGL context, forcing a clean map rebuild
  const [mapEpoch, setMapEpoch] = useState(0)
  const [streetMode, setStreetMode] = useState(false)
  // Read by the init effect so a map rebuilt mid-session keeps the current view
  const streetModeRef = useRef(false)
  streetModeRef.current = streetMode
  const [showStreetView, setShowStreetView] = useState(false)

  const onlineCount = nearby.filter(u => u.online).length
  const baseLat = gpsCoords?.lat ?? 40.7484
  const baseLng = gpsCoords?.lng ?? -73.9857
  // First GPS fix anchors seed/pulse pins so GPS jitter doesn't shuffle them
  const anchorRef = useRef<{ lat: number; lng: number } | null>(null)
  if (gpsCoords && !anchorRef.current) anchorRef.current = gpsCoords
  const anchorLat = anchorRef.current?.lat ?? baseLat
  const anchorLng = anchorRef.current?.lng ?? baseLng
  // Follow the user's position until they pan/zoom themselves
  const followRef = useRef(true)
  const hasCenteredRef = useRef(false)
  const [following, setFollowing] = useState(true)

  // ── Load MapLibre ────────────────────────────────────────────────────────
  useEffect(() => {
    if (ml || mapFailed) return
    let live = true
    loadMapLib().then(
      lib => { if (live) setMl(() => lib) },
      err => { console.warn('[map] library failed to load', err); if (live) setMapFailed(true) },
    )
    return () => { live = false }
  }, [ml, mapFailed])

  // ── Init Mapbox map ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!ml || !mapContainerRef.current || mapFailed || mapRef.current) return
    let map: maplibregl.Map
    try {
      map = new ml.Map({
      container: mapContainerRef.current,
      style: MAP_STYLE_URL,
      center: [baseLng, baseLat],
      zoom: 15.5,
      pitch: streetModeRef.current ? 60 : 0,
      bearing: 0,
      // iOS Safari evicts heavy WebGL contexts; keep the GPU footprint small
      canvasContextAttributes: { antialias: false },
      attributionControl: { compact: true },
      })
    } catch (err) {
      console.warn('[map] init failed', err)
      setMapFailed(true)
      return
    }
    // Rebuild instead of leaving a blank map: lost GPU context, or style never loads (bad network)
    const rebuild = (why: string) => {
      triesRef.current += 1
      console.warn(`[map] ${why}, rebuild ${triesRef.current}/${MAX_MAP_TRIES}`)
      setMapReady(false)
      if (triesRef.current >= MAX_MAP_TRIES) setMapFailed(true)
      else setTimeout(() => setMapEpoch(e => e + 1), 1500 * triesRef.current)
    }
    const loadTimer = setTimeout(() => { if (!map.loaded()) rebuild('style load timed out') }, MAP_LOAD_TIMEOUT_MS)
    map.on('webglcontextlost', () => rebuild('WebGL context lost'))
    map.on('error', (e: maplibregl.ErrorEvent) => console.warn('[map]', e.error?.message ?? e))
    // The "dark" basemap style references sprite images (e.g. "wood-pattern" for forest
    // landcover) that its own sprite sheet doesn't actually ship — an upstream style gap,
    // not something in our control. Rather than leave those fills transparent and spam the
    // console, synthesize a subtle hatch texture on demand so any missing pattern still reads
    // as texture against the dark basemap.
    map.on('styleimagemissing', (e) => {
      if (map.hasImage(e.id)) return
      const size = 16
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, size); ctx.lineTo(size, 0)
      ctx.moveTo(-size / 2, size / 2); ctx.lineTo(size / 2, -size / 2)
      ctx.moveTo(size / 2, size * 1.5); ctx.lineTo(size * 1.5, size / 2)
      ctx.stroke()
      map.addImage(e.id, ctx.getImageData(0, 0, size, size))
    })
    map.on('load', () => {
      clearTimeout(loadTimer)
      triesRef.current = 0
      add3dBuildings(map, streetModeRef.current)
      setBuildings3d(map, streetModeRef.current)
      setMapReady(true)
    })
    map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-left')
    // Fires on drag/zoom/rotate/pitch; `originalEvent` is only set when the user caused it
    // (vs. a programmatic map.flyTo/jumpTo), which is all every caller here checks for.
    const stopFollowing = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) { followRef.current = false; setFollowing(false) }
    }
    map.on('dragstart', stopFollowing)
    map.on('zoomstart', stopFollowing)
    map.on('rotatestart', stopFollowing)
    map.on('pitchstart', stopFollowing)
    hasCenteredRef.current = false
    mapRef.current = map
    return () => {
      clearTimeout(loadTimer)
      nearbyMarkersRef.current.forEach(m => m.remove())
      pulseMarkersRef.current.forEach(m => m.remove())
      spotMarkersRef.current.forEach(m => m.remove())
      spotMarkersRef.current = []
      myMarkerRef.current?.remove()
      nearbyMarkersRef.current.clear()
      pulseMarkersRef.current.clear()
      map.remove()
      mapRef.current = null
    }
  }, [ml, mapFailed, mapEpoch])

  // ── Follow GPS ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!mapRef.current || !mapReady || !gpsCoords) return
    if (!hasCenteredRef.current) {
      hasCenteredRef.current = true
      mapRef.current.jumpTo({ center: [gpsCoords.lng, gpsCoords.lat] })
      return
    }
    if (!followRef.current) return
    mapRef.current.easeTo({ center: [gpsCoords.lng, gpsCoords.lat], duration: 1000 })
  }, [gpsCoords?.lat, gpsCoords?.lng, mapReady])

  const recenter = () => {
    followRef.current = true
    setFollowing(true)
    if (mapRef.current) {
      mapRef.current.easeTo({ center: [baseLng, baseLat], zoom: streetMode ? 16.5 : 15.5, duration: 800 })
    }
  }

  // ── Street view toggle: pitch + zoom ────────────────────────────────────
  useEffect(() => {
    if (!mapRef.current || !mapReady) return
    setBuildings3d(mapRef.current, streetMode)
    mapRef.current.easeTo({
      pitch: streetMode ? 60 : 0,
      bearing: 0,
      zoom: streetMode ? 16.5 : 15.5,
      duration: 800,
    })
  }, [streetMode, mapReady])

  // ── Cruising spots: load what's in view after each pan/zoom ─────────────
  const loadSpots = useCallback(async () => {
    const map = mapRef.current
    if (!map || !showSpots) return
    if (map.getZoom() < 11) { setSpots([]); setSpotsHint('Zoom in to see spots'); return }
    setSpotsHint(null)
    const b = map.getBounds()
    const box = { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }
    setSpots(await getSpots(box))
    // First visit to an area: ask the server to fetch venues, then look again once they've likely landed
    if (shouldRequestVenues(box) && await requestVenues(box) > 0) {
      setTimeout(() => { if (mapRef.current === map) loadSpots() }, 45_000)
      setTimeout(() => { if (mapRef.current === map) loadSpots() }, 120_000)
    }
  }, [showSpots])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    let t: ReturnType<typeof setTimeout> | undefined
    const onMove = () => { clearTimeout(t); t = setTimeout(loadSpots, 400) }
    map.on('moveend', onMove)
    loadSpots()
    return () => { clearTimeout(t); map.off('moveend', onMove) }
  }, [mapReady, loadSpots])

  useEffect(() => {
    spotMarkersRef.current.forEach(m => m.remove())
    spotMarkersRef.current = []
    if (!ml || !mapRef.current || !mapReady || !showSpots) return
    spotMarkersRef.current = spots.map(s =>
      new ml.Marker({ element: spotMarkerEl(s, () => setOpenSpot(s)) }).setLngLat([s.lng, s.lat]).addTo(mapRef.current!))
  }, [ml, spots, showSpots, mapReady])

  const { reload: reloadGlows } = useGlowLayer(ml, mapReady ? mapRef.current : null, mapReady, showGlows, setOpenGlow)
  const toggleGlows = () => setShowGlows(v => {
    try { localStorage.setItem('he_show_glows', v ? '0' : '1') } catch { /* noop */ }
    return !v
  })
  // Glows go where you are, not where the map is pointed
  const startGlow = () => gpsCoords ? setDropGlowAt(gpsCoords) : showError('Turn on location to leave a glow')

  const toggleSpots = () => setShowSpots(v => {
    try { localStorage.setItem('he_show_spots', v ? '0' : '1') } catch { /* noop */ }
    if (v) setSpots([])
    return !v
  })
  const confirmSpotPin = () => {
    const c = mapRef.current?.getCenter()
    setPickingSpot(false)
    if (c) setAddSpotAt({ lat: c.lat, lng: c.lng })
  }

  // ── My pin marker ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!ml || !mapRef.current || !mapReady) return
    myMarkerRef.current?.remove()
    const el = document.createElement('div')
    el.style.cssText = `width:48px;height:48px;border-radius:50%;background:${isGhost ? 'rgba(100,255,218,0.08)' : `linear-gradient(135deg,${myProfile.color ?? C.accent}88,${myProfile.color ?? C.accent}22)`};border:2.5px solid ${isGhost ? C.ghost : myProfile.color ?? C.accent};display:flex;align-items:center;justify-content:center;font-size:22px;cursor:grab;box-shadow:0 0 16px ${isGhost ? C.ghost : myProfile.color ?? C.accent}44;z-index:100;transition:box-shadow .3s`
    el.textContent = isGhost ? '👻' : (myProfile.emoji ?? '🔥')
    el.title = myProfile.name ?? 'You'
    const marker = new ml.Marker({ element: el, draggable: false })
      .setLngLat([baseLng, baseLat])
      .addTo(mapRef.current)
    myMarkerRef.current = marker
    return () => { marker.remove(); myMarkerRef.current = null }
  }, [ml, myProfile.emoji, myProfile.color, myProfile.name, isGhost, mapReady])

  // Move (don't rebuild) my pin as GPS updates
  useEffect(() => {
    myMarkerRef.current?.setLngLat([baseLng, baseLat])
  }, [baseLat, baseLng])

  // ── Nearby user markers ──────────────────────────────────────────────────
  useEffect(() => {
    if (!ml || !mapRef.current || !mapReady) return
    nearbyMarkersRef.current.forEach(m => m.remove())
    nearbyMarkersRef.current.clear()
    // Locations are snapped server-side to a ~200 m grid, so several people can share one point; fan them out
    const stackCount = new Map<string, number>()
    nearby.forEach((u) => {
      let lat: number, lng: number
      const loc = u.location ?? null
      if (loc?.lat && loc?.lng) {
        const key = `${loc.lat},${loc.lng}`
        const n = stackCount.get(key) ?? 0
        stackCount.set(key, n + 1)
        const ring = n === 0 ? 0 : 0.00035 * Math.ceil(n / 6)
        const angle = (n % 6) * (Math.PI / 3)
        lat = loc.lat + Math.sin(angle) * ring
        lng = loc.lng + Math.cos(angle) * ring * 1.3
      } else return
      const el = document.createElement('div')
      el.style.cssText = `display:flex;flex-direction:column;align-items:center;cursor:pointer;`
      const avatar = document.createElement('div')
      // Spotlight (invite reward): gold ring and glow, drawn above other pins
      const ring = u.spotlight ? `border:3px solid ${SPOTLIGHT_GOLD};box-shadow:0 0 0 3px ${SPOTLIGHT_GOLD}33,0 0 22px ${SPOTLIGHT_GOLD}aa;` : `border:2px solid ${u.color};box-shadow:0 2px 14px ${u.color}44;`
      avatar.style.cssText = `width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,${u.color}88,${u.color}22);${ring}display:flex;align-items:center;justify-content:center;font-size:20px;transition:transform .15s;`
      avatar.textContent = u.emoji ?? '🔥'
      avatar.onmouseenter = () => { avatar.style.transform = 'scale(1.12)' }
      avatar.onmouseleave = () => { avatar.style.transform = 'scale(1)' }
      const label = document.createElement('div')
      label.style.cssText = `font-size:10px;color:#9497aa;margin-top:3px;white-space:nowrap;font-family:'DM Mono',monospace;background:rgba(8,9,13,0.75);padding:2px 7px;border-radius:5px;backdrop-filter:blur(4px);`
      label.textContent = u.spotlight ? `🔦 ${u.name}` : u.name
      if (u.spotlight) { label.style.color = SPOTLIGHT_GOLD; el.style.zIndex = '2' }
      el.appendChild(avatar); el.appendChild(label)
      const status = liveStatus(u)
      if (status) {
        // Available now: amber ring + status chip, drawn above other pins
        avatar.style.boxShadow = `0 0 0 3px ${C.amber}, 0 0 18px ${C.amber}88`
        const chip = document.createElement('div')
        chip.style.cssText = `font-size:9px;font-weight:800;color:#000;background:${C.amber};padding:1px 6px;border-radius:6px;margin-top:2px;white-space:nowrap;font-family:'DM Mono',monospace;`
        chip.textContent = status
        el.appendChild(chip)
        el.style.zIndex = '3'
      }
      el.addEventListener('click', () => onSelectUser(u))
      const marker = new ml.Marker({ element: el }).setLngLat([lng, lat]).addTo(mapRef.current!)
      nearbyMarkersRef.current.set(u.id, marker)
    })
  }, [ml, nearby, anchorLat, anchorLng, mapReady])

  // ── Pulse Room beacon markers ────────────────────────────────────────────
  useEffect(() => {
    if (!ml || !mapRef.current || !mapReady) return
    pulseMarkersRef.current.forEach(m => m.remove())
    pulseMarkersRef.current.clear()
    const nightRooms = new Set(nights.map(n => n.room_id).filter(Boolean))
    const ringRooms = pulseRooms.filter(r => Date.now() < r.expiresAt && !nightRooms.has(r.id))
    ringRooms.forEach((room, i) => {
      const angle = (i / Math.max(ringRooms.length, 1)) * Math.PI * 2
      const lat = anchorLat + Math.sin(angle) * 0.0012
      const lng = anchorLng + Math.cos(angle) * 0.0015
      const el = document.createElement('div')
      el.style.cssText = `display:flex;flex-direction:column;align-items:center;cursor:pointer;`
      const beacon = document.createElement('div')
      beacon.style.cssText = `width:42px;height:42px;border-radius:50%;background:${room.pulseColor}22;border:2px solid ${room.pulseColor};display:flex;align-items:center;justify-content:center;font-size:18px;box-shadow:0 0 18px ${room.pulseColor}55;animation:roomGlow 2s infinite;`
      beacon.textContent = '📡'
      const lbl = document.createElement('div')
      lbl.style.cssText = `font-size:9px;color:${room.pulseColor};margin-top:4px;white-space:nowrap;font-family:'DM Mono',monospace;font-weight:700;background:rgba(8,9,13,0.75);padding:2px 7px;border-radius:5px;`
      lbl.textContent = room.name
      const sub = document.createElement('div')
      sub.style.cssText = `font-size:9px;color:#6b6d7d;margin-top:1px;white-space:nowrap;font-family:'DM Mono',monospace;background:rgba(8,9,13,0.75);padding:1px 6px;border-radius:4px;`
      sub.textContent = `${room.memberIds.length} inside`
      el.appendChild(beacon); el.appendChild(lbl); el.appendChild(sub)
      el.addEventListener('click', () => onOpenPulseRoom(room.id))
      const marker = new ml.Marker({ element: el }).setLngLat([lng, lat]).addTo(mapRef.current!)
      pulseMarkersRef.current.set(room.id, marker)
    })
  }, [ml, pulseRooms, nights, anchorLat, anchorLng, mapReady])

  // ── Nights at spots: a brass tag above the spot's pin ────────────────────
  useEffect(() => {
    nightMarkersRef.current.forEach(m => m.remove())
    nightMarkersRef.current = []
    if (!ml || !mapRef.current || !mapReady) return
    const perSpot = new Map<string, number>() // stack several nights at one spot instead of piling them up
    nights.forEach(n => {
      const k = perSpot.get(n.spot_id) ?? 0
      perSpot.set(n.spot_id, k + 1)
      const live = nightWhen(n) === 'Live now'
      const el = document.createElement('button')
      el.type = 'button'
      el.setAttribute('aria-label', `Night: ${n.title}, ${nightWhen(n)}`)
      el.style.cssText = `display:flex;align-items:center;gap:6px;padding:4px 10px 4px 6px;border-radius:999px;background:rgba(23,13,18,0.88);border:1px solid ${V.brass};color:${V.ivory};font:600 11px ${VF.ui};white-space:nowrap;cursor:pointer;box-shadow:0 0 ${live ? 18 : 8}px ${V.brass}${live ? '88' : '44'};${live ? 'animation:roomGlow 2s infinite;' : ''}`
      const moon = document.createElement('span'); moon.textContent = '🌙'
      const txt = document.createElement('span'); txt.textContent = n.title.length > 22 ? n.title.slice(0, 21) + '…' : n.title
      const when = document.createElement('span'); when.textContent = live ? 'LIVE' : nightWhen(n).split(' · ')[0]
      when.style.cssText = `color:${live ? V.brassUp : V.smoke};letter-spacing:.08em;font-size:10px;`
      el.append(moon, txt, when)
      el.addEventListener('click', e => { e.stopPropagation(); onOpenNight?.(n) })
      nightMarkersRef.current.push(new ml.Marker({ element: el, anchor: 'bottom', offset: [0, -42 - k * 28] }).setLngLat([n.lng, n.lat]).addTo(mapRef.current!))
    })
  }, [ml, nights, mapReady, onOpenNight])

  // ── Fallback: no WebGL or map kept failing → CSS canvas map ──────────────
  if (mapFailed) {
    const positions = nearby.map((u, idx) => {
      if (u.isSeed) {
        const seedSlots = [{ x: 12, y: 12 }, { x: 85, y: 10 }, { x: 8, y: 80 }, { x: 88, y: 82 }, { x: 50, y: 8 }, { x: 90, y: 48 }, { x: 6, y: 50 }, { x: 50, y: 90 }]
        return seedSlots[idx % seedSlots.length]
      }
      let hash = 0
      for (let i = 0; i < u.id.length; i++) hash = (hash * 31 + u.id.charCodeAt(i)) & 0xffff
      return { x: 10 + (hash % 80), y: 10 + ((hash >> 4) % 75) }
    })
    return (
      <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        <div data-map="1" role="region" aria-label="Cruising map" style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: `radial-gradient(ellipse at 50% 60%, #0d2016 0%, #080e0a 55%, ${C.bg} 100%)` }}>
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.14, pointerEvents: 'none' }}>
            <defs><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="#22c55e" strokeWidth="0.5" /></pattern></defs>
            <rect width="100%" height="100%" fill="url(#grid)" />
          </svg>
          <div style={{ position: 'absolute', left: `${myPos.x}%`, top: `${myPos.y}%`, width: 280, height: 280, borderRadius: '50%', background: `radial-gradient(circle, ${C.accent}20 0%, transparent 70%)`, transform: 'translate(-50%,-50%)', pointerEvents: 'none', zIndex: 2 }} />
          {isGhost && <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(45deg, transparent, transparent 20px, rgba(100,255,218,0.01) 20px, rgba(100,255,218,0.01) 40px)', pointerEvents: 'none', zIndex: 1 }} />}
          {nearby.map((u, i) => (
            <div key={u.id} style={{ position: 'absolute', left: `${positions[i].x}%`, top: `${positions[i].y}%`, transform: 'translate(-50%,-50%)', cursor: 'pointer', zIndex: 10 }} onClick={() => onSelectUser(u)}>
              <Avatar user={u} size={44} />
              <div style={{ textAlign: 'center', fontSize: 10, color: C.muted, marginTop: 3, fontFamily: FONT, whiteSpace: 'nowrap' }}>{u.name}</div>
            </div>
          ))}
          {pulseRooms.map((room, i) => {
            const bx = 20 + (i * 30) % 60; const by = 30 + (i * 20) % 40
            if (Date.now() > room.expiresAt) return null
            return (
              <div key={room.id} style={{ position: 'absolute', left: `${bx}%`, top: `${by}%`, transform: 'translate(-50%,-50%)', zIndex: 20, cursor: 'pointer' }} onClick={() => onOpenPulseRoom(room.id)}>
                <div style={{ position: 'absolute', width: 40, height: 40, borderRadius: '50%', border: `2px solid ${room.pulseColor}`, left: '50%', top: '50%', transform: 'translate(-50%,-50%)', animation: 'pulseBeacon 2s ease-out infinite' }} />
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: `${room.pulseColor}22`, border: `2px solid ${room.pulseColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, animation: 'roomGlow 2s infinite' }}>📡</div>
                <div style={{ textAlign: 'center', fontSize: 9, color: room.pulseColor, marginTop: 4, fontFamily: FONT, fontWeight: 700, whiteSpace: 'nowrap' }}>{room.name}</div>
              </div>
            )
          })}
          <MyPin profile={myProfile} pos={myPos} onMove={onMovePin} isGhost={isGhost} />
          <div style={{ position: 'absolute', left: `${myPos.x}%`, top: `${myPos.y}%`, transform: 'translate(-50%,-50%)', width: 120, height: 120, borderRadius: '50%', border: `1px solid ${isGhost ? C.ghost + '20' : C.accent + '30'}`, pointerEvents: 'none', zIndex: 5 }} />
          <div style={{ position: 'absolute', left: `${myPos.x}%`, top: `${myPos.y}%`, transform: 'translate(-50%,-50%)', width: 200, height: 200, borderRadius: '50%', border: `1px solid ${isGhost ? C.ghost + '10' : C.accent + '15'}`, pointerEvents: 'none', zIndex: 5 }} />
          <div style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', border: `1px solid ${C.border2}`, borderRadius: 20, padding: '5px 12px', fontSize: 11, color: C.green, fontFamily: FONT, zIndex: 30 }}>● {presenceLabel(onlineCount)}</div>
          {emptyOverlay}
          {!isGhost && <button onClick={onCreatePulseRoom} style={{ position: 'absolute', bottom: 'calc(76px + env(safe-area-inset-bottom))', right: 14, background: `linear-gradient(135deg, ${C.accent}, ${C.purple})`, border: 'none', borderRadius: 16, padding: '10px 16px', color: '#fff', fontWeight: 700, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, boxShadow: `0 4px 20px ${C.accent}44`, zIndex: 30 }}><span style={{ fontSize: 16 }}>📡</span> Start Pulse Room</button>}
        </div>
      </div>
    )
  }

  return (
    <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
      {/* Map container */}
      <div ref={mapContainerRef} role="region" aria-label="Cruising map" style={{ position: 'absolute', inset: 0, background: C.bg }} />
      {!mapReady && (
        <div aria-live="polite" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 3, color: C.dim, fontSize: 12, fontFamily: FONT }}>
          Loading map…
        </div>
      )}

      {/* Ghost tint overlay */}
      {isGhost && <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(45deg, transparent, transparent 20px, rgba(100,255,218,0.015) 20px, rgba(100,255,218,0.015) 40px)', pointerEvents: 'none', zIndex: 2 }} />}

      {/* Top-right: online count */}
      <div style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(10px)', border: `1px solid ${C.border2}`, borderRadius: 20, padding: '5px 12px', fontSize: 11, color: C.green, fontFamily: FONT, zIndex: 30 }}>
        ● {presenceLabel(onlineCount)}
      </div>

      {/* Street / 3D view toggle */}
      <div style={{ position: 'absolute', top: 52, right: 12, display: 'flex', flexDirection: 'column', gap: 6, zIndex: 30 }}>
        <button
          onClick={() => setStreetMode(s => !s)}
          title={streetMode ? 'Overview' : 'Street-level view'}
          aria-label={streetMode ? 'Overview map' : 'Street-level view'}
          aria-pressed={streetMode}
          style={{ background: streetMode ? C.accent : 'rgba(0,0,0,0.65)', backdropFilter: 'blur(10px)', border: `1px solid ${streetMode ? C.accent : C.border2}`, borderRadius: 10, padding: '6px 10px', fontSize: 16, color: '#fff', lineHeight: 1 }}
        >
          {streetMode ? '🗺️' : '🏙️'}<span style={{ display: 'block', fontSize: 9, fontWeight: 700, marginTop: 3, letterSpacing: 0.3, opacity: 0.85 }}>{streetMode ? 'Map' : '3D'}</span>
        </button>
        <button
          onClick={() => isPremium ? setShowStreetView(true) : showError('Street View is a premium feature 🔒')}
          title="Google Street View"
          aria-label="Google Street View"
          style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(10px)', border: `1px solid ${isPremium ? C.blue : C.border2}`, borderRadius: 10, padding: '6px 10px', fontSize: 16, color: isPremium ? '#fff' : C.dim, lineHeight: 1 }}
        >
          📷<span style={{ display: 'block', fontSize: 9, fontWeight: 700, marginTop: 3, letterSpacing: 0.3, opacity: 0.85 }}>Street</span>
        </button>
        <button
          onClick={toggleSpots}
          title={showSpots ? 'Hide cruising spots' : 'Show cruising spots'}
          aria-label={showSpots ? 'Hide cruising spots' : 'Show cruising spots'}
          aria-pressed={showSpots}
          style={{ background: showSpots ? 'rgba(245,158,11,0.25)' : 'rgba(0,0,0,0.65)', backdropFilter: 'blur(10px)', border: `1px solid ${showSpots ? '#f59e0b' : C.border2}`, borderRadius: 10, padding: '6px 10px', fontSize: 16, color: '#fff', lineHeight: 1 }}
        >
          📍<span style={{ display: 'block', fontSize: 9, fontWeight: 700, marginTop: 3, letterSpacing: 0.3, opacity: 0.85 }}>Spots</span>
        </button>
        {showSpots && (
          <button
            onClick={() => { setOpenSpot(null); setPickingSpot(true) }}
            title="Add a spot"
            aria-label="Add a spot"
            style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(10px)', border: `1px solid ${C.border2}`, borderRadius: 10, padding: '6px 10px', fontSize: 16, color: '#fff', lineHeight: 1 }}
          >
            ＋<span style={{ display: 'block', fontSize: 9, fontWeight: 700, marginTop: 3, letterSpacing: 0.3, opacity: 0.85 }}>Add</span>
          </button>
        )}
        <button
          onClick={toggleGlows}
          title={showGlows ? 'Hide glows' : 'Show glows'}
          aria-label={showGlows ? 'Hide glows' : 'Show glows'}
          aria-pressed={showGlows}
          style={{ background: showGlows ? 'rgba(181,124,255,0.25)' : 'rgba(0,0,0,0.65)', backdropFilter: 'blur(10px)', border: `1px solid ${showGlows ? '#b57cff' : C.border2}`, borderRadius: 10, padding: '6px 10px', fontSize: 16, color: '#fff', lineHeight: 1 }}
        >
          ✨<span style={{ display: 'block', fontSize: 9, fontWeight: 700, marginTop: 3, letterSpacing: 0.3, opacity: 0.85 }}>Glows</span>
        </button>
        {showGlows && (
          <button
            onClick={() => { setOpenGlow(null); startGlow() }}
            title="Leave a glow"
            aria-label="Leave a glow"
            style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(10px)', border: `1px solid ${C.border2}`, borderRadius: 10, padding: '6px 10px', fontSize: 16, color: '#fff', lineHeight: 1 }}
          >
            🕯️<span style={{ display: 'block', fontSize: 9, fontWeight: 700, marginTop: 3, letterSpacing: 0.3, opacity: 0.85 }}>Glow</span>
          </button>
        )}
        {!following && (
          <button
            onClick={recenter}
            title="Center on me"
            aria-label="Center on me"
            style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(10px)', border: `1px solid ${C.border2}`, borderRadius: 10, padding: '6px 10px', fontSize: 16, color: '#fff', lineHeight: 1 }}
          >
            🎯<span style={{ display: 'block', fontSize: 9, fontWeight: 700, marginTop: 3, letterSpacing: 0.3, opacity: 0.85 }}>Me</span>
          </button>
        )}
      </div>

      {!pickingSpot && emptyOverlay}

      {/* Create Pulse Room FAB */}
      {!isGhost && !pickingSpot && (
        <button onClick={onCreatePulseRoom} style={{ position: 'absolute', bottom: 'calc(76px + env(safe-area-inset-bottom))', right: 14, background: `linear-gradient(135deg, ${C.accent}, ${C.purple})`, border: 'none', borderRadius: 16, padding: '10px 16px', color: '#fff', fontWeight: 700, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, boxShadow: `0 4px 20px ${C.accent}44`, zIndex: 30 }}>
          <span style={{ fontSize: 16 }}>📡</span> Start Pulse Room
        </button>
      )}

      {showSpots && spotsHint && !pickingSpot && (
        <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,0.65)', border: `1px solid ${C.border2}`, borderRadius: 20, padding: '5px 12px', fontSize: 11, color: C.muted, fontFamily: FONT, zIndex: 30, pointerEvents: 'none' }}>{spotsHint}</div>
      )}

      {/* Add-spot picker: move the map under a fixed crosshair */}
      {pickingSpot && (
        <>
          <div aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-100%)', fontSize: 34, zIndex: 31, pointerEvents: 'none', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.6))' }}>📍</div>
          <div style={{ position: 'absolute', left: 12, right: 12, bottom: 'calc(76px + env(safe-area-inset-bottom))', zIndex: 32, background: C.surface, border: `1px solid ${C.border2}`, borderRadius: 16, padding: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, fontSize: 12, color: C.muted }}>Move the map so the pin sits on the spot</div>
            <button onClick={() => setPickingSpot(false)} style={{ padding: '9px 12px', borderRadius: 10, background: C.surf3, color: C.muted, fontSize: 13, fontWeight: 700 }}>Cancel</button>
            <button onClick={confirmSpotPin} style={{ padding: '9px 12px', borderRadius: 10, background: '#f59e0b', color: '#1a1200', fontSize: 13, fontWeight: 800 }}>Pin here</button>
          </div>
        </>
      )}
      {openSpot && <SpotSheet key={openSpot.id} spot={openSpot} theme={ST} onClose={() => setOpenSpot(null)} onChanged={loadSpots} extra={spotExtra?.(openSpot, () => setOpenSpot(null))} />}
      {openGlow && <GlowSheet key={openGlow.id} glow={openGlow} theme={ST} myId={myProfile.id ?? ''} onClose={() => setOpenGlow(null)} onChanged={reloadGlows} />}
      {dropGlowAt && <DropGlowSheet at={dropGlowAt} theme={ST} onClose={() => setDropGlowAt(null)}
        onDropped={() => { setDropGlowAt(null); showError(`🕯️ Glow left. Others will see it in a few minutes.`); reloadGlows() }} />}
      {addSpotAt && <AddSpotSheet at={addSpotAt} theme={ST} onClose={() => setAddSpotAt(null)}
        onAdded={() => { setAddSpotAt(null); showError('📍 Spot sent for review — only you can see it for now'); loadSpots() }} />}

      {/* Street View modal */}
      {showStreetView && gpsCoords && (
        <StreetViewModal lat={gpsCoords.lat} lng={gpsCoords.lng} onClose={() => setShowStreetView(false)} />
      )}
    </div>
  )
}

// ─── The Buffet Theme Tokens ──────────────────────────────────────────────────
const WH = {
  bg: '#0a0305',
  surface: '#110508',
  surf2: '#190a0e',
  surf3: '#221014',
  neon: '#ff1654',
  neonDim: '#ff165433',
  neonGlow: '#ff165466',
  pink: '#ff6b9d',
  lipstick: '#c0124a',
  marquee: '#ffe066',
  border: 'rgba(255,22,84,0.12)',
  border2: 'rgba(255,22,84,0.22)',
  text: '#ffd6e0',
  dim: '#7a3a4a',
  muted: '#b06070',
}

const WH_CSS = `
  @keyframes neonFlicker {
    0%,19%,21%,23%,25%,54%,56%,100% { text-shadow: 0 0 4px #ff1654, 0 0 10px #ff1654, 0 0 20px #ff1654; }
    20%,24%,55% { text-shadow: none; }
  }
  @keyframes marqueeScroll { 0% { transform: translateX(100%) } 100% { transform: translateX(-100%) } }
  @keyframes scanline { 0% { top: -10% } 100% { top: 110% } }
  @keyframes ripple { 0% { transform: scale(1); opacity: 0.6 } 100% { transform: scale(2.5); opacity: 0 } }
  @keyframes breathe { 0%,100%{opacity:0.7} 50%{opacity:1} }
`

// ─── The Buffet Global Chat ───────────────────────────────────────────────────
const HIDDEN_GHOSTS_KEY = 'he-hidden-ghost-posts'
function GlobalChat({ userId, isGhost, blockedIds, onBlock }: { userId: string | null; isGhost: boolean; blockedIds: Set<string>; onBlock: (id: string) => void }) {
  const onlineIds = useOnlineIds()
  const [allMessages, setMessages] = useState<GlobalMessage[]>([])
  // People you blocked drop out of the room for you. Ghost posts carry no sender, so they can't be matched.
  // Ghost posts you hid or reported stay hidden on this device
  const [hiddenGhosts, setHiddenGhosts] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(HIDDEN_GHOSTS_KEY) ?? '[]') as string[]) } catch { return new Set() }
  })
  const hideGhost = (id: string) => setHiddenGhosts(prev => {
    const next = new Set(prev).add(id)
    try { localStorage.setItem(HIDDEN_GHOSTS_KEY, JSON.stringify([...next].slice(-200))) } catch { /* private mode: hidden for this visit only */ }
    return next
  })
  const messages = useMemo(() => allMessages.filter(m => (!m.sender_id || !blockedIds.has(m.sender_id)) && !hiddenGhosts.has(m.id)), [allMessages, blockedIds, hiddenGhosts])
  const [safety, setSafety] = useState<(SafetyTarget & { said: string }) | null>(null)
  const [ghostSafety, setGhostSafety] = useState<{ id: string; said: string } | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [onlineCount, setOnlineCount] = useState(0)
  const liveCount = onlineIds ? onlineIds.size : onlineCount
  const [inputFocused, setInputFocused] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    getGlobalMessages(60).then(({ data }) => { if (data) setMessages(data as GlobalMessage[]) })
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('online', true).then(({ count }) => setOnlineCount(count ?? 0))
    const sub = subscribeToGlobalChat((msg) => setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]))
    return () => { supabase.removeChannel(sub) }
  }, [])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const send = async () => {
    const text = input.trim()
    if (!text || !userId || sending) return
    setSending(true); setInput('')

    if (isGhost) {
      const ghostMsg: GlobalMessage = {
        id: `ghost_${Date.now()}`, sender_id: userId, content: text,
        created_at: new Date().toISOString(), media_url: null, media_type: null,
        sender: { id: userId, name: '👻 Ghost', emoji: '👻', color: C.ghost, photo_url: null },
      }
      setMessages(prev => [...prev, ghostMsg])
      const { error } = await postGlobalMessage(text, true)
      if (error) showError("Ghost message didn't send.")
      setSending(false); inputRef.current?.focus()
      return
    }

    // Server-side rate limit: max 20 global messages per minute per user
    const oneMinAgo = new Date(Date.now() - 60000).toISOString()
    const { count } = await supabase
      .from('global_messages')
      .select('id', { count: 'exact', head: true })
      .eq('sender_id', userId)
      .gte('created_at', oneMinAgo)
    if ((count ?? 0) >= 20) {
      showError('Slow down — max 20 messages per minute in The Buffet')
      setSending(false); setInput(text); return
    }

    const { data, error } = await sendGlobalMessage(userId, text)
    if (error) { showError('Failed to send'); setInput(text) }
    else if (data) { const msg = data as GlobalMessage; setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]) }
    setSending(false); inputRef.current?.focus()
  }

  const fmt = (ts: string) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: WH.bg, position: 'relative', overflow: 'hidden' }}>
      <style>{WH_CSS}</style>

      {/* Scanline effect */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1, overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, height: '2px', background: 'linear-gradient(transparent, rgba(255,22,84,0.06), transparent)', animation: 'scanline 6s linear infinite' }} />
      </div>

      {/* Subtle noise texture */}
      <div style={{ position: 'absolute', inset: 0, opacity: 0.03, pointerEvents: 'none', zIndex: 1, backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 256 256\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'noise\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'4\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23noise)\'/%3E%3C/svg%3E")' }} />

      {/* Header */}
      <div style={{ position: 'relative', zIndex: 2, flexShrink: 0, background: `linear-gradient(180deg, ${WH.surface} 0%, ${WH.bg} 100%)`, borderBottom: `1px solid ${WH.border2}`, padding: '0 0 0 0' }}>

        {/* Marquee ticker */}
        <div style={{ overflow: 'hidden', background: WH.neon, height: 22, display: 'flex', alignItems: 'center' }}>
          <div style={{ whiteSpace: 'nowrap', fontSize: 10, fontWeight: 800, color: '#000', letterSpacing: 2, fontFamily: FONT, animation: 'marqueeScroll 18s linear infinite' }}>
            ★ THE BUFFET ★ KEEP IT HOT ★ SAY WHAT YOU WANT ★ NO LIMITS ★ THE BUFFET ★ KEEP IT HOT ★ SAY WHAT YOU WANT ★ NO LIMITS ★
          </div>
        </div>

        {/* Title row */}
        <div style={{ padding: '10px 16px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 900, fontSize: 22, letterSpacing: -0.5, color: WH.neon, animation: 'neonFlicker 5s infinite', lineHeight: 1 }}>
              THE BUFFET
            </div>
            <div style={{ fontSize: 10, color: WH.muted, marginTop: 3, letterSpacing: 1, fontFamily: FONT }}>
              KEEP IT HOT · {presenceLabel(liveCount, 'LIVE')} {isGhost && <span style={{ color: C.ghost }}>· 👻 GHOST</span>}
            </div>
          </div>

          {/* Live pulse orb */}
          <div style={{ position: 'relative', width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ position: 'absolute', width: 36, height: 36, borderRadius: '50%', border: `1px solid ${WH.neon}`, animation: 'ripple 2s ease-out infinite' }} />
            <div style={{ position: 'absolute', width: 36, height: 36, borderRadius: '50%', border: `1px solid ${WH.neon}`, animation: 'ripple 2s ease-out infinite 0.7s' }} />
            <div style={{ width: 16, height: 16, borderRadius: '50%', background: WH.neon, boxShadow: `0 0 8px ${WH.neon}, 0 0 20px ${WH.neonGlow}`, animation: 'breathe 2s ease-in-out infinite' }} />
          </div>
        </div>

        {/* Neon divider */}
        <div style={{ height: 1, background: `linear-gradient(90deg, transparent, ${WH.neon}, ${WH.pink}, ${WH.neon}, transparent)`, opacity: 0.5 }} />
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 14px', display: 'flex', flexDirection: 'column', gap: 12, position: 'relative', zIndex: 2 }}>
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', paddingTop: 60 }}>
            <div style={{ fontSize: 48, marginBottom: 12, filter: `drop-shadow(0 0 12px ${WH.neon})` }}>💋</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: WH.neon, letterSpacing: 1 }}>THE BUFFET IS OPEN</div>
            <div style={{ fontSize: 12, color: WH.muted, marginTop: 6, fontFamily: FONT }}>No one's said a word yet.</div>
            <div style={{ fontSize: 12, color: WH.dim, marginTop: 3, fontFamily: FONT }}>Be the slut that breaks the silence.</div>
          </div>
        )}

        {messages.map((msg, i) => {
          const mine = msg.sender_id === userId
          const sender = msg.sender
          const prevMsg = messages[i - 1]
          const showHeader = !prevMsg || prevMsg.sender_id !== msg.sender_id
          const isGhostMsg = msg.content.startsWith('👻 ')
          const displayContent = isGhostMsg ? msg.content.slice(2) : msg.content

          // Mine: right-aligned hot pink bubble
          if (mine) return (
            <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}>
              <div style={{
                maxWidth: '76%',
                background: `linear-gradient(135deg, ${WH.neon}, ${WH.lipstick})`,
                borderRadius: '18px 18px 4px 18px',
                padding: '10px 15px',
                fontSize: 14, lineHeight: 1.45, color: '#fff',
                boxShadow: `0 2px 12px ${WH.neonDim}`,
              }}>{displayContent}</div>
              <div style={{ fontSize: 10, color: WH.dim, fontFamily: FONT, marginRight: 4 }}>{fmt(msg.created_at)}</div>
            </div>
          )

          // Ghost message
          if (isGhostMsg) return (
            <div key={msg.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'rgba(100,255,218,0.05)', border: `1px dashed ${C.ghost}44`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0 }}>👻</div>
              <div style={{ maxWidth: '72%' }}>
                {showHeader && <div style={{ fontSize: 10, color: C.ghost, fontWeight: 700, marginBottom: 3, fontFamily: FONT, letterSpacing: 0.5 }}>👻 GHOST</div>}
                <div style={{ background: 'rgba(100,255,218,0.06)', border: `1px solid ${C.ghost}22`, borderRadius: '4px 18px 18px 18px', padding: '10px 14px', fontSize: 14, lineHeight: 1.45, color: C.ghost }}>
                  {displayContent}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3 }}>
                  <span style={{ fontSize: 10, color: WH.dim, fontFamily: FONT }}>{fmt(msg.created_at)}</span>
                  {userId && <button onClick={() => setGhostSafety({ id: msg.id, said: displayContent })} aria-label="Report or hide this ghost post" style={{ padding: '0 4px', fontSize: 11, color: WH.dim }}>🚩</button>}
                </div>
              </div>
            </div>
          )

          // Other user
          const sColor = sender?.color ?? WH.neon
          const canAct = !!userId && !!msg.sender_id
          const openSafety = () => { if (canAct) setSafety({ id: msg.sender_id!, name: sender?.name || 'this member', said: displayContent }) }
          return (
            <div key={msg.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              {/* Avatar: tap to report or block */}
              <div style={{ width: 30, flexShrink: 0 }}>
                {showHeader && (
                  <button onClick={openSafety} disabled={!canAct} tabIndex={-1} aria-hidden="true" style={{ width: 30, height: 30, padding: 0, borderRadius: '50%', background: `${sColor}18`, border: `1.5px solid ${sColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, overflow: 'hidden', boxShadow: `0 0 8px ${sColor}44`, cursor: canAct ? 'pointer' : 'default' }}>
                    {sender?.photo_url ? <MediaImg src={sender.photo_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" /> : sender?.emoji ?? '👤'}
                  </button>
                )}
              </div>

              {/* Bubble */}
              <div style={{ maxWidth: '72%' }}>
                {showHeader && (
                  <button onClick={openSafety} disabled={!canAct} aria-label={canAct ? `${sender?.name ?? 'Member'}: report or block` : undefined} style={{ display: 'block', padding: 0, fontSize: 10, color: sColor, fontWeight: 800, marginBottom: 3, fontFamily: FONT, letterSpacing: 0.5, textShadow: `0 0 6px ${sColor}66`, cursor: canAct ? 'pointer' : 'default' }}>
                    {sender?.name?.toUpperCase() ?? 'ANONYMOUS'}
                  </button>
                )}
                <div style={{
                  background: WH.surf2,
                  border: `1px solid ${WH.border}`,
                  borderRadius: '4px 18px 18px 18px',
                  padding: '10px 14px',
                  fontSize: 14, lineHeight: 1.45, color: WH.text,
                }}>
                  {displayContent}
                </div>
                <div style={{ fontSize: 10, color: WH.dim, marginTop: 3, fontFamily: FONT }}>{fmt(msg.created_at)}</div>
              </div>
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>

      {safety && userId && (
        <SafetySheet theme={SFT} myId={userId} target={safety} onClose={() => setSafety(null)} onBlock={onBlock}
          context={`Reported from The Buffet. Their message: "${safety.said.slice(0, 300)}"`} />
      )}
      {ghostSafety && userId && (
        <AnonPostSheet theme={SFT} myId={userId} kind="ghost_post" postId={ghostSafety.id} label="this ghost post" quote={ghostSafety.said.slice(0, 200)}
          onHide={() => { hideGhost(ghostSafety.id); return null }}
          onReported={() => { const id = ghostSafety.id; setTimeout(() => { hideGhost(id); setGhostSafety(null) }, 1500) }}
          onClose={() => setGhostSafety(null)} />
      )}

      {/* Input bar */}
      <div style={{ position: 'relative', zIndex: 2, flexShrink: 0 }}>
        {/* Glow line above input when focused */}
        <div style={{ height: 1, background: inputFocused ? `linear-gradient(90deg, transparent, ${WH.neon}, ${WH.pink}, transparent)` : `linear-gradient(90deg, transparent, ${WH.border2}, transparent)`, transition: 'all 0.3s' }} />

        {userId ? (
          <div style={{ display: 'flex', gap: 8, padding: '10px 12px 12px', background: WH.surface, alignItems: 'center' }}>
            {isGhost && (
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(100,255,218,0.06)', border: `1px solid ${C.ghost}33`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>👻</div>
            )}
            <div style={{ flex: 1, position: 'relative' }}>
              <input
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                placeholder={isGhost ? "whisper as ghost..." : "say something filthy..."}
                maxLength={500}
                style={{
                  width: '100%',
                  background: isGhost ? 'rgba(100,255,218,0.04)' : WH.surf3,
                  border: `1px solid ${inputFocused ? (isGhost ? C.ghost : WH.neon) : WH.border}`,
                  borderRadius: 12,
                  padding: '11px 14px',
                  color: isGhost ? C.ghost : WH.text,
                  fontSize: 14,
                  outline: 'none',
                  boxShadow: inputFocused ? `0 0 0 3px ${isGhost ? C.ghost + '18' : WH.neonDim}` : 'none',
                  transition: 'all 0.2s',
                  caretColor: isGhost ? C.ghost : WH.neon,
                }}
              />
            </div>
            <button
              onClick={send}
              disabled={!input.trim() || sending}
              style={{
                width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                background: input.trim() ? (isGhost ? C.ghost : `linear-gradient(135deg, ${WH.neon}, ${WH.lipstick})`) : WH.surf3,
                color: input.trim() ? (isGhost ? WH.bg : '#fff') : WH.dim,
                fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center',
                opacity: sending ? 0.5 : 1,
                boxShadow: input.trim() && !isGhost ? `0 2px 12px ${WH.neonDim}` : 'none',
                transition: 'all 0.15s',
              }}
            >
              {sending ? <span style={{ fontSize: 12 }}>…</span> : '↑'}
            </button>
          </div>
        ) : (
          <div style={{ padding: '16px', background: WH.surface, textAlign: 'center' }}>
            <div style={{ fontSize: 13, color: WH.muted }}>Complete onboarding to join The Buffet</div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── In-App Toast ─────────────────────────────────────────────────────────────
interface Toast { id: string; title: string; body: string; tag: string }

function InAppToastContainer() {
  const [toasts, setToasts] = useState<Toast[]>([])

  useEffect(() => {
    return onInAppNotification((title, body, tag) => {
      const id = `${tag}_${Date.now()}`
      setToasts(prev => [...prev.slice(-2), { id, title, body, tag }])
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000)
    })
  }, [])

  if (toasts.length === 0) return null

  return (
    <div style={{ position: 'fixed', top: 'calc(60px + env(safe-area-inset-top))', left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 460, padding: '0 12px', zIndex: 999, display: 'flex', flexDirection: 'column', gap: 8, pointerEvents: 'none' }}>
      {toasts.map(t => (
        <div key={t.id} style={{ background: C.surf2, border: `1px solid ${C.border2}`, borderRadius: 14, padding: '12px 16px', display: 'flex', gap: 12, alignItems: 'center', boxShadow: '0 8px 32px rgba(0,0,0,0.5)', animation: 'slideDown 0.25s ease', pointerEvents: 'auto' }}>
          <div style={{ width: 36, height: 36, borderRadius: '50%', background: `${C.accent}22`, border: `1px solid ${C.accent}44`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>
            {t.tag.startsWith('match') ? '❤️' : t.tag.startsWith('msg') ? '💬' : '🔔'}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: C.text }}>{t.title}</div>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.body}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Push Permission Prompt ────────────────────────────────────────────────────
function PushPermissionPrompt({ title, body, iosInstall, onEnable, onInstall, onDone }: {
  title: string; body: string
  /** iPhone in a Safari tab: push only works from the Home Screen app, so the button opens the install steps. */
  iosInstall: boolean
  onEnable: () => Promise<unknown>; onInstall: () => void; onDone: () => void
}) {
  const [requesting, setRequesting] = useState(false)

  const request = async () => {
    if (iosInstall) { onInstall(); onDone(); return }
    setRequesting(true)
    await onEnable()
    onDone()
  }

  return (
    <div style={{ position: 'fixed', bottom: 76, left: 12, right: 12, zIndex: 400, animation: 'slideUp 0.3s ease' }}>
      <div style={{ background: C.surf2, border: `1px solid ${C.accent}33`, borderRadius: 16, padding: '16px', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 14 }}>
          <div style={{ fontSize: 28, lineHeight: 1 }}>🔔</div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>{title}</div>
            <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5 }}>{body}</div>
            {iosInstall && <div style={{ fontSize: 12, color: C.dim, lineHeight: 1.5, marginTop: 6 }}>On iPhone, alerts only work once Hole Eaters is on your Home Screen. It takes 10 seconds.</div>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={request} disabled={requesting} style={{ flex: 1, padding: '12px', borderRadius: 12, background: C.accent, color: '#fff', fontWeight: 700, fontSize: 14, opacity: requesting ? 0.7 : 1 }}>
            {requesting ? 'Turning on…' : iosInstall ? 'Show me how' : 'Turn on alerts'}
          </button>
          <button onClick={onDone} style={{ padding: '12px 16px', borderRadius: 12, background: C.surf3, color: C.dim, fontWeight: 600, fontSize: 14 }}>
            Not now
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Global Error Toast ───────────────────────────────────────────────────────
type ErrToast = { id: string; msg: string }
const _errListeners = new Set<(msg: string) => void>()
export function showError(msg: string) { _errListeners.forEach(fn => fn(msg)) }

function ErrorToastContainer() {
  const [toasts, setToasts] = useState<ErrToast[]>([])
  useEffect(() => {
    const fn = (msg: string) => {
      const id = String(Date.now())
      setToasts(prev => [...prev.slice(-2), { id, msg }])
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500)
    }
    _errListeners.add(fn)
    return () => { _errListeners.delete(fn) }
  }, [])
  if (!toasts.length) return null
  return (
    <div style={{ position: 'fixed', top: 'calc(60px + env(safe-area-inset-top))', left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 460, padding: '0 12px', zIndex: 1000, pointerEvents: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
      {toasts.map(t => (
        <div key={t.id} style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 12, padding: '11px 16px', color: '#ef4444', fontSize: 13, fontWeight: 600, animation: 'slideDown 0.2s ease', display: 'flex', gap: 8, alignItems: 'center' }}>
          <span>⚠️</span><span>{t.msg}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Auth Screen (Sign Up / Sign In) ──────────────────────────────────────────
// `hasSession`: a guest came here to save their account. Leaving must keep that session, because a fresh
// anonymous sign-in would orphan their profile.
function AuthScreen({ onSuccess, onClose, hasSession }: { onSuccess: () => void; onClose: () => void; hasSession: boolean }) {
  useBackClose(onClose)
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [success, setSuccess] = useState('')

  const inputStyle: React.CSSProperties = {
    background: C.surf3, border: `1px solid ${C.border2}`, borderRadius: 12,
    padding: '13px 16px', color: C.text, fontSize: 15, width: '100%', outline: 'none',
  }

  const submit = async () => {
    if (!email.trim() || password.length < 6) { setErr('Email + 6+ char password required'); return }
    setLoading(true); setErr('')
    if (mode === 'signup') {
      const { error } = await signUpEmail(email.trim(), password)
      if (error) { setErr(error.message); setLoading(false); return }
      setSuccess('Account created! Check your email to confirm, then sign in.')
      setMode('signin'); setLoading(false); return
    } else {
      const { error } = await signInEmail(email.trim(), password)
      if (error) { setErr(error.message); setLoading(false); return }
      onSuccess()
    }
    setLoading(false)
  }

  // No password needed: emails a one-tap sign-in link to an existing account
  const sendLink = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr('Enter your email first'); return }
    setLoading(true); setErr(''); setSuccess('')
    const { error } = await sendSignInLink(email.trim())
    setLoading(false)
    if (error) setErr(/signups not allowed|not found/i.test(error.message) ? 'No account with that email. Sign up instead.' : error.message)
    else setSuccess(`Sign-in link sent to ${email.trim()}. Open it on this device.`)
  }

  return (
    <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 'calc(64px + env(safe-area-inset-top)) 24px 24px', position: 'relative' }}>
      <style>{GCSS}</style>
      <NavButton kind="back" label="Go back" onClick={onClose} style={{ position: 'absolute', top: 'calc(12px + env(safe-area-inset-top))', left: 12 }} />
      <div style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <img src="/brand/logo.webp" alt="Hole Eaters" width={220} style={{ display: 'block', margin: '0 auto 8px', height: 'auto', mixBlendMode: 'lighten' }} />
          <div style={{ color: C.dim, fontSize: 13, marginTop: 6 }}>{mode === 'signin' ? 'Sign in to your account' : 'Create your account'}</div>
        </div>

        {success && <div style={{ background: `${C.green}18`, border: `1px solid ${C.green}44`, borderRadius: 12, padding: '12px 16px', color: C.green, fontSize: 13, marginBottom: 16 }}>{success}</div>}
        {err && <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, padding: '12px 16px', color: '#ef4444', fontSize: 13, marginBottom: 16 }}>{err}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" type="email" autoComplete="email" style={inputStyle} />
          <input value={password} onChange={e => setPassword(e.target.value)} placeholder="Password (6+ characters)" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} onKeyDown={e => e.key === 'Enter' && submit()} style={inputStyle} />
          <button onClick={submit} disabled={loading} style={{ padding: '15px', borderRadius: 14, background: loading ? C.surf3 : C.accent, color: loading ? C.dim : '#fff', fontWeight: 800, fontSize: 16, opacity: loading ? 0.7 : 1, transition: 'all 0.15s', marginTop: 4 }}>
            {loading ? '...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
          {mode === 'signin' && (
            <button onClick={sendLink} disabled={loading} style={{ padding: '13px', borderRadius: 14, background: 'transparent', border: `1px solid ${C.border2}`, color: C.text, fontWeight: 700, fontSize: 14 }}>
              ✉️ Email me a sign-in link
            </button>
          )}
        </div>

        <div style={{ textAlign: 'center', marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button onClick={() => { setMode(m => m === 'signin' ? 'signup' : 'signin'); setErr(''); setSuccess('') }} style={{ color: C.muted, fontSize: 14 }}>
            {mode === 'signin' ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
          </button>
          {mode === 'signin' && (
            <button onClick={async () => {
              if (!email.trim()) { setErr('Enter your email first'); return }
              setLoading(true)
              const { error } = await sendPasswordReset(email.trim())
              setLoading(false)
              if (error) setErr(error.message)
              else setSuccess('Password reset email sent — check your inbox')
            }} style={{ color: C.dim, fontSize: 13 }}>
              Forgot password?
            </button>
          )}
          <button onClick={async () => { if (hasSession) { onClose(); return } setLoading(true); await signInAnon().catch(() => {}); setLoading(false); onSuccess() }} style={{ color: C.dim, fontSize: 12 }}>
            {hasSession ? 'Continue as guest' : 'Continue as guest (session may not persist)'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Account Upgrade Banner ────────────────────────────────────────────────────
// ─── Finish-profile nudge ─────────────────────────────────────────────────────
// Onboarding only asks name + age, so the rest of the profile is requested here, once the person
// has seen the map. Hidden for good once there's a photo and the eat-role survey, or after "Later" ×2.
const FINISH_KEY = 'he_finish_nudge'
function FinishProfileNudge({ profile, onOpen }: { profile: Partial<Pick<Profile, 'photo_url' | 'details'>>; onOpen: () => void }) {
  const incomplete = !profile.photo_url || !profile.details?.eat_role
  const [state, setState] = useState(() => { try { return JSON.parse(localStorage.getItem(FINISH_KEY) || '{"later":0,"until":0}') as { later: number; until: number } } catch { return { later: 0, until: 0 } } })
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!incomplete || state.later >= 2 || state.until > Date.now()) return
    const t = setTimeout(() => setShow(true), 20_000) // let them look around first
    return () => clearTimeout(t)
  }, [incomplete, state])
  if (!show || !incomplete) return null
  const later = () => {
    const next = { later: state.later + 1, until: Date.now() + 2 * 86_400_000 }
    try { localStorage.setItem(FINISH_KEY, JSON.stringify(next)) } catch { /* private mode */ }
    setState(next); setShow(false)
  }
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: V.velvet2, borderBottom: `1px solid ${V.hairline}`, fontSize: 12, color: V.ivory, flexShrink: 0, fontFamily: VF.ui }}>
      <span style={{ flex: 1, lineHeight: 1.4 }}>{profile.photo_url ? 'Add your stats so guys know what you’re into.' : 'Add a photo so guys know who’s looking.'}</span>
      <button onClick={() => { setShow(false); onOpen() }} style={{ minHeight: 32, padding: '6px 12px', borderRadius: 2, background: V.ember, color: '#fff', fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Finish profile</button>
      <button aria-label="Later" onClick={later} style={{ minWidth: 32, minHeight: 32, color: V.smoke, fontSize: 16 }}>✕</button>
    </div>
  )
}

const UPGRADE_SNOOZE_KEY = 'he_upgrade_snoozed_until'
const UPGRADE_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000
function UpgradeBanner({ isAnon }: { isAnon: boolean }) {
  const [show, setShow] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  // Most profiles are guests (no email), and a guest profile lives only in this browser. Closing the banner
  // snoozes it for a few days instead of hiding it for good, so nobody loses their profile without a second ask.
  useEffect(() => {
    if (!isAnon) return
    const snoozedUntil = Number(localStorage.getItem(UPGRADE_SNOOZE_KEY) ?? 0)
    if (Date.now() < snoozedUntil) return
    const timer = setTimeout(() => setShow(true), 15000)
    return () => clearTimeout(timer)
  }, [isAnon])

  if (!show || done || !isAnon) return null

  const upgrade = async () => {
    if (!email.trim() || password.length < 6) return
    setLoading(true)
    const { error } = await upgradeAnon(email.trim(), password)
    if (error) { showError(error.message); setLoading(false); return }
    setDone(true)
  }

  return (
    <div style={{ position: 'fixed', bottom: 76, left: 12, right: 12, zIndex: 400, animation: 'slideUp 0.3s ease' }}>
      <div style={{ background: C.surf2, border: `1px solid ${C.purple}44`, borderRadius: 16, padding: expanded ? 16 : '12px 16px', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}>
        {!expanded ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 18 }}>🔐</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>Save your account</div>
              <div style={{ fontSize: 11, color: C.dim }}>Your guest profile lives only in this browser. Add an email so clearing it or changing phones doesn't lose your profile and chats.</div>
            </div>
            <button onClick={() => setExpanded(true)} style={{ padding: '6px 12px', borderRadius: 8, background: C.purple, color: '#fff', fontWeight: 700, fontSize: 12 }}>Save</button>
            <button aria-label="Not now" onClick={() => { setShow(false); localStorage.setItem(UPGRADE_SNOOZE_KEY, String(Date.now() + UPGRADE_SNOOZE_MS)) }} style={{ color: C.dim, fontSize: 16 }}>✕</button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 800, fontSize: 15 }}>🔐 Save your account</div>
            <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" type="email" style={{ background: C.surf3, border: `1px solid ${C.border2}`, borderRadius: 10, padding: '10px 14px', color: C.text, fontSize: 14, outline: 'none' }} />
            <input value={password} onChange={e => setPassword(e.target.value)} placeholder="Password (6+ chars)" type="password" style={{ background: C.surf3, border: `1px solid ${C.border2}`, borderRadius: 10, padding: '10px 14px', color: C.text, fontSize: 14, outline: 'none' }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={upgrade} disabled={loading} style={{ flex: 1, padding: '11px', borderRadius: 10, background: C.purple, color: '#fff', fontWeight: 700, fontSize: 14 }}>{loading ? '...' : 'Save Account'}</button>
              <button onClick={() => setExpanded(false)} style={{ padding: '11px 14px', borderRadius: 10, background: C.surf3, color: C.dim, fontWeight: 600 }}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Who Viewed Me ─────────────────────────────────────────────────────────────
type ProfileView = {
  viewed_at: string
  viewer: Pick<Profile, 'id' | 'name' | 'emoji' | 'color' | 'photo_url' | 'role' | 'online'> | null
}
function ViewedMeScreen({ userId }: { userId: string }) {
  const [views, setViews] = useState<ProfileView[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getProfileViews(userId).then(({ data }) => {
      setViews((data as unknown as ProfileView[]) ?? [])
      setLoading(false)
    })
  }, [userId])

  const fmt = (ts: string) => {
    const d = new Date(ts)
    const diff = Date.now() - d.getTime()
    if (diff < 60000) return 'just now'
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
    return `${Math.floor(diff / 86400000)}d ago`
  }

  return (
    <div style={{ padding: 16 }}>
      <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 4 }}>👁️ Who Viewed You</div>
      <div style={{ fontSize: 12, color: C.dim, marginBottom: 16 }}>Last 50 profile views</div>
      {loading && <div style={{ textAlign: 'center', color: C.dim, padding: 40 }}>Loading...</div>}
      {!loading && views.length === 0 && (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>👁️</div>
          <div style={{ color: C.dim, fontSize: 14 }}>No views yet. Move your pin around.</div>
        </div>
      )}
      {views.map((v, i) => {
        const viewer = v.viewer
        if (!viewer) return null
        return (
          <div key={i} style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: `1px solid ${C.border}`, alignItems: 'center' }}>
            <Avatar user={viewer} size={44} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{viewer.name}</div>
              <div style={{ fontSize: 12, color: viewer.color, marginTop: 1 }}>{viewer.role}</div>
            </div>
            <div style={{ fontSize: 11, color: C.dim, fontFamily: FONT }}>{fmt(v.viewed_at)}</div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Skeleton Loader ──────────────────────────────────────────────────────────
function Skeleton({ w = '100%', h = 16, radius = 8, style = {} }: { w?: string | number; h?: number; radius?: number; style?: React.CSSProperties }) {
  return (
    <div style={{ width: w, height: h, borderRadius: radius, background: `linear-gradient(90deg, ${C.surf2} 25%, ${C.surf3} 50%, ${C.surf2} 75%)`, backgroundSize: '200% 100%', animation: 'shimmer 1.4s infinite', flexShrink: 0, ...style }} />
  )
}

function MatchesSkeleton() {
  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 0 }}>
      {[0,1,2,3].map(i => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${C.border}` }}>
          <Skeleton w={48} h={48} radius={24} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Skeleton w="55%" h={14} />
            <Skeleton w="35%" h={11} />
          </div>
        </div>
      ))}
    </div>
  )
}

function NearbySkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {[0,1,2,3,4].map(i => (
        <div key={i} style={{ display: 'flex', gap: 12, padding: '14px 16px', borderBottom: `1px solid ${C.border}` }}>
          <Skeleton w={50} h={50} radius={25} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
            <Skeleton w="45%" h={14} />
            <Skeleton w="70%" h={12} />
            <Skeleton w="30%" h={10} />
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Offline Banner ────────────────────────────────────────────────────────────
function OfflineBanner() {
  const [offline, setOffline] = useState(!navigator.onLine)
  useEffect(() => {
    const on = () => setOffline(false)
    const off = () => setOffline(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  if (!offline) return null
  return (
    <div style={{ position: 'fixed', top: 'calc(52px + env(safe-area-inset-top))', left: 0, right: 0, zIndex: 900, background: '#92400e', padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
      <span>📡</span>
      <span style={{ fontSize: 12, fontWeight: 700, color: '#fef3c7' }}>No connection — some features unavailable</span>
    </div>
  )
}

// ─── Pass Undo Toast ──────────────────────────────────────────────────────────
// Mounted inline in Root — notified via callback

// ─── Admin Dashboard ──────────────────────────────────────────────────────────
type ReportWithProfiles = Report & {
  reporter: Pick<Profile, 'id' | 'name' | 'emoji' | 'color'> | null
  reported: Pick<Profile, 'id' | 'name' | 'emoji' | 'color' | 'photo_url' | 'bio' | 'role' | 'age' | 'tags'> | null
}
type BanWithProfile = Ban & { profile: Pick<Profile, 'id' | 'name' | 'emoji' | 'color'> | null }

function AdminDashboard({ onClose }: { onClose: () => void }) {
  useBackClose(onClose)
  const [tab, setTab] = useState<'stats' | 'reports' | 'reviews' | 'spots' | 'videos' | 'users' | 'bans'>('stats')
  const [spotQueue, setSpotQueue] = useState<number | null>(null)
  const [flaggedReviews, setFlaggedReviews] = useState<FlaggedReview[]>([])
  // Daily database security checks (pg_cron → security_check_runs)
  const [secRun, setSecRun] = useState<{ ran_at: string; passed: number; failed: number; results: { ok: boolean; what: string }[] } | null>(null)
  useEffect(() => {
    supabase.from('security_check_runs').select('ran_at,passed,failed,results').order('ran_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => setSecRun(data as typeof secRun))
  }, [])
  const [stats, setStats] = useState<Record<string, number> | null>(null)
  const [reports, setReports] = useState<ReportWithProfiles[]>([])
  const [users, setUsers] = useState<Profile[]>([])
  const [bans, setBans] = useState<BanWithProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [adminId, setAdminId] = useState('')

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setAdminId(data.user?.id ?? ''))
    load()
  }, [])

  const load = async () => {
    setLoading(true)
    const [s, r, u, b, fr] = await Promise.all([
      getAdminStats(),
      getReports('pending'),
      getAllProfiles(),
      getBans(),
      getFlaggedReviews(),
    ])
    setFlaggedReviews(fr.data)
    if (s.data) setStats(s.data as Record<string, number>)
    if (r.data) setReports(r.data as ReportWithProfiles[])
    if (u.data) setUsers(u.data as Profile[])
    if (b.data) setBans(b.data as BanWithProfile[])
    setLoading(false)
  }

  const handleBan = async (userId: string, reason: string) => {
    await banUser(userId, adminId, reason)
    await load()
  }

  const handleAction = async (reportId: string, status: ReportStatus, action?: string) => {
    await updateReportStatus(reportId, status, adminId, action)
    setReports(prev => prev.filter(r => r.id !== reportId))
  }

  const TABS = [
    { id: 'stats', label: '📊 Stats' },
    { id: 'reports', label: `🚨 Reports${reports.length ? ` (${reports.length})` : ''}` },
    { id: 'reviews', label: `⭐ Reviews${flaggedReviews.length ? ` (${flaggedReviews.length})` : ''}` },
    { id: 'spots', label: `📍 Spots${spotQueue ? ` (${spotQueue})` : ''}` },
    { id: 'videos', label: '🎬 Videos' },
    { id: 'users', label: '👥 Users' },
    { id: 'bans', label: '🚫 Bans' },
  ] as const

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 900, background: C.bg, display: 'flex', flexDirection: 'column', animation: 'fadeIn 0.2s ease' }}>
      <style>{GCSS}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 'calc(8px + env(safe-area-inset-top)) 16px 8px', background: C.surface, borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
        <NavButton kind="back" label="Go back" onClick={onClose} />
        <div style={{ fontWeight: 800, fontSize: 15 }}>⚙️ Admin Dashboard</div>
        <div style={{ marginLeft: 'auto', fontSize: 11, color: C.dim, fontFamily: FONT }}>v{APP_VERSION}</div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: `1px solid ${C.border}`, flexShrink: 0, overflowX: 'auto' }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{ padding: '11px 16px', fontSize: 13, fontWeight: tab === t.id ? 700 : 400, color: tab === t.id ? C.accent : C.dim, borderBottom: `2px solid ${tab === t.id ? C.accent : 'transparent'}`, whiteSpace: 'nowrap' }}>{t.label}</button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        {loading && <div style={{ textAlign: 'center', color: C.dim, padding: 40 }}>Loading...</div>}

        {/* Stats */}
        {!loading && tab === 'stats' && secRun && (
          <div style={{ background: C.surf2, border: `1px solid ${secRun.failed ? 'rgba(239,68,68,0.5)' : C.green + '55'}`, borderRadius: 14, padding: 16, marginBottom: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{secRun.failed ? '⚠️' : '🛡️'} Security checks: {secRun.passed}/{secRun.passed + secRun.failed} passed</div>
            <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>Runs daily · last {new Date(secRun.ran_at).toLocaleString()}</div>
            {secRun.results.filter(r => !r.ok).map(r => <div key={r.what} style={{ fontSize: 12, color: '#ef4444', marginTop: 6 }}>✗ {r.what}</div>)}
          </div>
        )}
        {!loading && tab === 'stats' && <PromoStats theme={{ surf2: C.surf2, border: C.border, text: C.text, dim: C.dim, accent: C.accent }} />}
        {!loading && tab === 'stats' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {stats && Object.entries(stats).map(([key, val]) => (
              <div key={key} style={{ background: C.surf2, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
                <div style={{ fontSize: 24, fontWeight: 800, color: C.accent }}>{String(val)}</div>
                <div style={{ fontSize: 12, color: C.dim, marginTop: 4, textTransform: 'capitalize' }}>{key.replace(/_/g, ' ')}</div>
              </div>
            ))}
            {!stats && <div style={{ color: C.dim, fontSize: 13, gridColumn: '1/-1' }}>No stats view configured in Supabase yet.</div>}
            <div style={{ background: C.surf2, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: C.accent }}>{users.length}</div>
              <div style={{ fontSize: 12, color: C.dim, marginTop: 4 }}>Total Users</div>
            </div>
            <div style={{ background: C.surf2, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: '#ef4444' }}>{reports.length}</div>
              <div style={{ fontSize: 12, color: C.dim, marginTop: 4 }}>Pending Reports</div>
            </div>
            <div style={{ background: C.surf2, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: C.amber }}>{bans.length}</div>
              <div style={{ fontSize: 12, color: C.dim, marginTop: 4 }}>Active Bans</div>
            </div>
          </div>
        )}

        {/* Reports */}
        {!loading && tab === 'reports' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {reports.length === 0 && <div style={{ textAlign: 'center', color: C.dim, padding: 40 }}>No pending reports 🎉</div>}
            {reports.map((r) => (
              <div key={r.id} style={{ background: C.surf2, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{r.reported?.name ?? 'Unknown'} <span style={{ color: C.dim, fontWeight: 400 }}>reported for</span> {r.reason}</div>
                    <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>by {r.reporter?.name ?? (r.reporter_id ? 'Unknown' : 'a member (kept private: anonymous post)')}</div>
                    {r.details && <div style={{ fontSize: 12, color: C.muted, marginTop: 4, fontStyle: 'italic' }}>"{r.details}"</div>}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => handleAction(r.id, 'actioned', 'warned')} style={{ flex: 1, padding: '8px', borderRadius: 8, background: `${C.amber}22`, border: `1px solid ${C.amber}44`, color: C.amber, fontWeight: 700, fontSize: 12 }}>Warn</button>
                  <button onClick={() => { if (r.reported) handleBan(r.reported.id, r.reason); handleAction(r.id, 'actioned', 'banned') }} style={{ flex: 1, padding: '8px', borderRadius: 8, background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#ef4444', fontWeight: 700, fontSize: 12 }}>Ban</button>
                  <button onClick={() => handleAction(r.id, 'dismissed')} style={{ flex: 1, padding: '8px', borderRadius: 8, background: C.surf3, color: C.dim, fontWeight: 700, fontSize: 12 }}>Dismiss</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Mounted while hidden too, so the tab shows its count */}
        <div style={{ display: !loading && tab === 'spots' ? 'block' : 'none' }}><SpotsReviewQueue theme={ST} onCount={setSpotQueue} /></div>

        {!loading && tab === 'reviews' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12, color: C.dim }}>Reviews the person reviewed reported as unfair. Hide removes it from their profile and flake scale.</div>
            {flaggedReviews.length === 0 && <div style={{ textAlign: 'center', color: C.dim, padding: 40 }}>No reported reviews 🎉</div>}
            {flaggedReviews.map(r => (
              <div key={r.id} style={{ background: C.surf2, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>
                  {r.reviewer_name ?? 'Unknown'} <span style={{ color: C.dim, fontWeight: 400 }}>reviewed</span> {r.reviewee_name ?? 'Unknown'}
                </div>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>
                  {{ showed: '✅ Showed up', late: '⏰ Late', flaked: '🫥 Flaked', chat_only: '💬 Chatted' }[r.met]}
                  {r.rating != null && <span style={{ color: C.amber, marginLeft: 8 }}>{'★'.repeat(r.rating)}<span style={{ opacity: 0.25 }}>{'★'.repeat(5 - r.rating)}</span></span>}
                  <span style={{ color: C.dim, marginLeft: 8 }}>{new Date(r.created_at).toLocaleDateString()}</span>
                </div>
                {r.tags.length > 0 && <div style={{ fontSize: 12, color: C.dim, marginTop: 4 }}>{r.tags.join(' · ')}</div>}
                {r.body && <div style={{ fontSize: 13, color: C.text, marginTop: 6, fontStyle: 'italic' }}>"{r.body}"</div>}
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button onClick={async () => { const { error } = await moderateReview(r.id, true); if (!error) setFlaggedReviews(p => p.filter(x => x.id !== r.id)) }} style={{ flex: 1, padding: '8px', borderRadius: 8, background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#ef4444', fontWeight: 700, fontSize: 12 }}>Hide review</button>
                  <button onClick={async () => { const { error } = await moderateReview(r.id, false); if (!error) setFlaggedReviews(p => p.filter(x => x.id !== r.id)) }} style={{ flex: 1, padding: '8px', borderRadius: 8, background: C.surf3, color: C.muted, fontWeight: 700, fontSize: 12 }}>Keep it</button>
                  <button onClick={() => { if (window.confirm(`Ban ${r.reviewer_name ?? 'this user'} for an abusive review?`)) handleBan(r.reviewer_id, 'Abusive review') }} style={{ padding: '8px 12px', borderRadius: 8, background: C.surf3, color: C.dim, fontWeight: 700, fontSize: 12 }}>Ban writer</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Users */}
        {!loading && tab === 'videos' && <VideoModeration theme={VT} />}

        {!loading && tab === 'users' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {users.map((u) => (
              <div key={u.id} style={{ display: 'flex', gap: 10, padding: '10px 0', borderBottom: `1px solid ${C.border}`, alignItems: 'center' }}>
                <Avatar user={u} size={36} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{u.name}</div>
                  <div style={{ fontSize: 11, color: C.dim }}>{[u.role, u.age, u.online ? '🟢 online' : '⚫ offline'].filter(Boolean).join(' · ')}</div>
                </div>
                <button onClick={() => handleBan(u.id, 'admin action')} style={{ padding: '5px 10px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', color: '#ef4444', fontSize: 11, fontWeight: 700 }}>Ban</button>
              </div>
            ))}
          </div>
        )}

        {/* Bans */}
        {!loading && tab === 'bans' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {bans.length === 0 && <div style={{ textAlign: 'center', color: C.dim, padding: 40 }}>No active bans</div>}
            {bans.map((b) => (
              <div key={b.id} style={{ display: 'flex', gap: 10, padding: '10px 0', borderBottom: `1px solid ${C.border}`, alignItems: 'center' }}>
                <Avatar user={b.profile ?? {}} size={36} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{b.profile?.name ?? b.user_id}</div>
                  <div style={{ fontSize: 11, color: C.dim }}>{b.reason}</div>
                </div>
                <button onClick={() => { unbanUser(b.user_id, adminId); load() }} style={{ padding: '5px 10px', borderRadius: 8, background: `${C.green}18`, color: C.green, fontSize: 11, fontWeight: 700 }}>Unban</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Version / Changelog ───────────────────────────────────────────────────────
function VersionScreen({ onClose }: { onClose: () => void }) {
  useBackClose(onClose)
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 600, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} onClick={onClose} />
      <div style={{ position: 'relative', background: C.surf2, borderRadius: '22px 22px 0 0', maxHeight: '80vh', overflow: 'auto', animation: 'slideUp 0.25s ease', padding: '20px 20px 40px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 18 }}>Hole Eaters</div>
            <div style={{ fontSize: 12, color: C.dim, fontFamily: FONT }}>v{APP_VERSION}</div>
          </div>
          <NavButton kind="close" label="Close" onClick={onClose} />
        </div>
        {CHANGELOG.map(entry => (
          <div key={entry.v} style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div style={{ background: C.accent, color: '#fff', borderRadius: 8, padding: '3px 10px', fontSize: 12, fontWeight: 800, fontFamily: FONT }}>v{entry.v}</div>
              <div style={{ fontSize: 12, color: C.dim }}>{entry.date}</div>
            </div>
            {entry.items.map((item, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, padding: '5px 0', borderBottom: `1px solid ${C.border}` }}>
                <span style={{ color: C.green, fontSize: 12, flexShrink: 0 }}>✓</span>
                <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.4 }}>{item}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Profile Editor ───────────────────────────────────────────────────────────
function ProfileEditor({ profile, onSave, onClose }: { profile: Partial<Profile>; onSave: (updated: Partial<Profile>) => Promise<void>; onClose: () => void }) {
  useBackClose(onClose)
  const [form, setForm] = useState({
    name: profile.name ?? '',
    age: String(profile.age ?? ''),
    role: profile.role ?? 'Versatile',
    bio: profile.bio ?? '',
    emoji: profile.emoji ?? '🔥',
    color: profile.color ?? C.accent,
    tags: profile.tags ?? [] as string[],
    photo_url: profile.photo_url ?? null as string | null,
    video_url: profile.video_url ?? null as string | null,
    details: (profile.details ?? {}) as ProfileDetails,
    anthem_url: profile.anthem_url ?? '',
  })
  const [newTag, setNewTag] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const inputStyle: React.CSSProperties = {
    background: C.surf3, border: `1px solid ${C.border2}`, borderRadius: 12,
    padding: '12px 14px', color: C.text, fontSize: 14, width: '100%', outline: 'none',
  }

  const handleSave = async () => {
    if (!form.name.trim() || Number(form.age) < 18) return
    const anthem_url = anthemForSave(form.anthem_url)
    if (anthem_url === undefined) return // invalid link; AnthemField shows the reason
    setSaving(true)
    await onSave({
      name: form.name.trim(),
      age: Number(form.age),
      role: form.role,
      bio: form.bio.trim(),
      emoji: form.emoji,
      color: form.color,
      tags: form.tags,
      photo_url: form.photo_url,
      video_url: form.video_url,
      details: form.details,
      anthem_url,
    })
    setSaving(false)
    setSaved(true)
    setTimeout(() => { setSaved(false); onClose() }, 800)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 600, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' }} onClick={onClose} />
      <div style={{ position: 'relative', background: C.surf2, borderRadius: '22px 22px 0 0', maxHeight: '92vh', display: 'flex', flexDirection: 'column', animation: 'slideUp 0.25s ease' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 20px 14px', borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 16 }}>Edit Profile</div>
          <div style={{ display: 'flex', gap: 10 }}>
            <NavButton kind="close" label="Close editor" onClick={onClose} />
          </div>
        </div>

        {/* Scrollable fields */}
        <div style={{ overflowY: 'auto', padding: '20px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* Name + Age row */}
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 2 }}>
              <div style={{ fontSize: 11, color: C.dim, marginBottom: 6, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Name</div>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} maxLength={30} style={inputStyle} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: C.dim, marginBottom: 6, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Age</div>
              <input value={form.age} onChange={e => setForm(f => ({ ...f, age: e.target.value }))} type="number" min={18} max={99} style={inputStyle} />
            </div>
          </div>

          {/* Role */}
          <div>
            <div style={{ fontSize: 11, color: C.dim, marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Role</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {ROLES.map(r => (
                <button key={r} onClick={() => setForm(f => ({ ...f, role: r }))} style={{ padding: '8px 14px', borderRadius: 20, background: form.role === r ? `${C.accent}22` : C.surf3, border: `1px solid ${form.role === r ? C.accent : C.border2}`, color: form.role === r ? C.accent : C.muted, fontWeight: form.role === r ? 700 : 400, fontSize: 13, transition: 'all 0.15s' }}>{r}</button>
              ))}
            </div>
          </div>

          {/* Stats, interests, sexual health */}
          <ProfileDetailsFields value={form.details} onChange={details => setForm(f => ({ ...f, details }))} sections={['eating', 'stats', 'interests', 'health']} theme={DT} />

          {/* Emoji + Color */}
          <div>
            <div style={{ fontSize: 11, color: C.dim, marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Vibe</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              {EMOJIS.map(e => (
                <button key={e} onClick={() => setForm(f => ({ ...f, emoji: e }))} style={{ width: 44, height: 44, fontSize: 24, borderRadius: 10, background: form.emoji === e ? `${C.accent}22` : C.surf3, border: `2px solid ${form.emoji === e ? C.accent : 'transparent'}`, transition: 'all 0.15s' }}>{e}</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {COLORS.map(col => (
                <button key={col} onClick={() => setForm(f => ({ ...f, color: col }))} style={{ width: 32, height: 32, borderRadius: '50%', background: col, border: `3px solid ${form.color === col ? '#fff' : 'transparent'}`, transition: 'border 0.15s' }} />
              ))}
            </div>
          </div>

          {/* Bio */}
          <div>
            <div style={{ fontSize: 11, color: C.dim, marginBottom: 6, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Bio</div>
            <textarea value={form.bio} onChange={e => setForm(f => ({ ...f, bio: e.target.value }))} rows={3} maxLength={200} placeholder="Say something..." style={{ ...inputStyle, resize: 'none', lineHeight: 1.5 }} />
          </div>

          {/* Anthem */}
          <AnthemField value={form.anthem_url} onChange={anthem_url => setForm(f => ({ ...f, anthem_url }))} theme={DT} />

          {/* Tags */}
          <div>
            <div style={{ fontSize: 11, color: C.dim, marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Tags</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {form.tags.map(t => (
                <span key={t} onClick={() => setForm(f => ({ ...f, tags: f.tags.filter(x => x !== t) }))} style={{ fontSize: 12, color: C.dim, background: C.surf3, padding: '4px 10px', borderRadius: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                  {t} <span style={{ opacity: 0.5 }}>✕</span>
                </span>
              ))}
            </div>
            <input value={newTag} onChange={e => setNewTag(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))}
              onKeyDown={e => { if (e.key === 'Enter' && newTag.trim() && form.tags.length < 8) { setForm(f => ({ ...f, tags: [...f.tags, newTag.trim()] })); setNewTag('') } }}
              placeholder="Add tag (Enter)" maxLength={20}
              style={{ ...inputStyle, width: '100%' }} />
          </div>

          {/* Media */}
          <div>
            <div style={{ fontSize: 11, color: C.dim, marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Photo / Video</div>
            <MediaUploadStep
              photoUrl={form.photo_url}
              videoUrl={form.video_url}
              color={form.color}
              emoji={form.emoji}
              onPhoto={url => setForm(f => ({ ...f, photo_url: url }))}
              onVideo={url => setForm(f => ({ ...f, video_url: url }))}
            />
          </div>

          {/* Save button */}
          <button
            onClick={handleSave}
            disabled={saving || !form.name.trim() || Number(form.age) < 18}
            style={{ width: '100%', padding: '15px', borderRadius: 14, background: saved ? C.green : C.accent, color: '#fff', fontWeight: 800, fontSize: 16, opacity: saving ? 0.7 : 1, transition: 'all 0.2s', marginBottom: 8 }}
          >
            {saved ? '✓ Saved' : saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Root ─────────────────────────────────────────────────────────────────────
type Screen = 'map' | 'list' | 'videos' | 'matches' | 'global' | 'profile'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function saveBlockedCopy(ids: Set<string>) {
  try { localStorage.setItem('he_blocked_ids', JSON.stringify([...ids])) } catch { /* private mode */ }
}

// Read before the first render: the "Go ghost" Home Screen shortcut opens /app?tab=map&ghost=1.
const LAUNCHED_AS_GHOST = takeLaunchFlag('ghost')

export default function App() {
  useEffect(() => { logPromoVisit() }, []) // ?src= links that skip the landing (signed-in visitors)
  const [user, setUser] = useState<User | null>(null)
  // True once the realtime socket carries this user's token. Channels joined before that run as the
  // public role: Postgres refuses their filters (likes.to_user) and drops every row RLS hides, so
  // like and message alerts stayed silent for the whole visit (Supabase logs, Dec 30).
  const [realtimeAuthed, setRealtimeAuthed] = useState(false)
  // Boot gate: splash stays up until auth + first profile lookup settle (min 1.6s, max 5s)
  const [authReady, setAuthReady] = useState(false)
  const [profileReady, setProfileReady] = useState(false)
  const [splashMinDone, setSplashMinDone] = useState(false)
  const [myProfile, setMyProfile] = useState<Partial<Profile> | null>(null)
  const [nearby, setNearby] = useState<(Profile & { isSeed?: boolean })[]>([])
  const [nearbyLoading, setNearbyLoading] = useState(true)
  const [myPos, setMyPos] = useState({ x: 50, y: 50 })
  const [screen, setScreen] = useState<Screen>(() => {
    // Notification taps open /?tab=inbox or /?tab=me
    const tab = new URLSearchParams(window.location.search).get('tab')
    return tab === 'inbox' ? 'matches' : tab === 'me' ? 'profile' : tab === 'videos' ? 'videos' : 'map'
  })
  const [selectedUser, setSelectedUser] = useState<(Profile & { isSeed?: boolean }) | null>(null)
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null)
  const [passedIds, setPassedIds] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('he_passed_ids') ?? '[]')) } catch { return new Set() }
  })
  const [blockedIds, setBlockedIds] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('he_blocked_ids') ?? '[]')) } catch { return new Set() }
  })
  // Derived: seeds always visible, real users filtered by blocklist.
  // Must sit below passedIds/blockedIds (reading them earlier crashed the app
  // as soon as real users loaded); memoized so map pins aren't rebuilt per render.
  // Live presence (Citadel) overrides the sticky profiles.online flag; null = Citadel off → keep the flag.
  const onlineIds = useOnlineIds()
  // Invite rewards (Spotlight, Founding Eater) for real profiles on screen; empty until the RPC answers.
  const perkIds = useMemo(() => nearby.filter(u => !u.isSeed).map(u => u.id), [nearby])
  const invitePerks = useInvitePerks(perkIds)
  useInviteRewardNotice(user?.id, !!myProfile?.name)
  const visibleNearby = useMemo(
    () => nearby
      .filter(u => u.isSeed || (!blockedIds.has(u.id) && !passedIds.has(u.id)))
      .map(u => {
        if (u.isSeed) return u
        const perk = invitePerks.get(u.id)
        return { ...u, ...(onlineIds ? { online: onlineIds.has(u.id) } : {}), spotlight: perk?.spotlight, founder: perk?.founder }
      }),
    [nearby, blockedIds, passedIds, onlineIds, invitePerks],
  )

  // End-to-end encryption: make sure this device has a chat key once the profile exists (keys belong to a profile)
  useEffect(() => {
    if (!user?.id || !myProfile?.name) return
    ensureDeviceKey(user.id).catch(e => console.warn('[e2ee] key setup failed', e))
  }, [user?.id, myProfile?.name])

  // Blocks live on the server; this phone keeps a copy so the map hides them before the list loads.
  // Older versions saved blocks only on the phone: upload those once, then the server's list wins,
  // so an Unblock (here or on another phone) isn't undone by a stale copy.
  useEffect(() => {
    if (!user?.id) return
    let live = true
    getBlockedIds().then(async serverIds => {
      if (!serverIds || !live) return // couldn't read it: keep the copy we have
      const server = new Set(serverIds)
      let synced = false
      try { synced = localStorage.getItem('he_blocks_synced') === '1' } catch { /* private mode */ }
      if (!synced) {
        let local: string[] = []
        try { local = JSON.parse(localStorage.getItem('he_blocked_ids') ?? '[]') } catch { /* bad copy */ }
        const legacy = local.filter(id => typeof id === 'string' && UUID_RE.test(id) && !server.has(id))
        const results = await Promise.all(legacy.map(id => blockUser(id)))
        legacy.forEach(id => server.add(id))
        if (results.every(r => !r.error)) { try { localStorage.setItem('he_blocks_synced', '1') } catch { /* private mode */ } }
      }
      if (!live) return
      saveBlockedCopy(server)
      setBlockedIds(server)
    })
    return () => { live = false }
  }, [user?.id])

  const handleBlock = (id: string) => {
    blockUser(id).then(({ error }) => { if (error) console.error('[block] save failed', error) })
    setBlockedIds(prev => {
      const next = new Set(prev)
      next.add(id)
      saveBlockedCopy(next)
      return next
    })
    setSelectedUser(null)
  }

  const handleUnblock = async (id: string): Promise<boolean> => {
    const { error } = await unblockUser(id)
    if (error) { console.error('[block] unblock failed', error); return false }
    setBlockedIds(prev => {
      const next = new Set(prev)
      next.delete(id)
      saveBlockedCopy(next)
      return next
    })
    return true
  }

  const handlePass = (id: string) => {
    setLastPassed(id)
    setPassedIds(prev => {
      const next = new Set(prev)
      next.add(id)
      localStorage.setItem('he_passed_ids', JSON.stringify([...next]))
      return next
    })
    setSelectedUser(null)
    setShowPassUndo(true)
    setTimeout(() => setShowPassUndo(false), 4000)
  }

  const handleUndoPass = () => {
    if (!lastPassed) return
    setPassedIds(prev => {
      const next = new Set(prev)
      next.delete(lastPassed)
      localStorage.setItem('he_passed_ids', JSON.stringify([...next]))
      return next
    })
    setLastPassed(null)
    setShowPassUndo(false)
  }

  const [activeMatch, setActiveMatch] = useState<{ match: Match; other: Profile } | null>(null)
  const [editingProfile, setEditingProfile] = useState(false)
  const [alertAsk, setAlertAsk] = useState<{ title: string; body: string } | null>(null)
  const [showInstall, setShowInstall] = useState(false)
  const [showAuth, setShowAuth] = useState(false)
  useBackClose(() => setScreen('map'), screen !== 'map', false) // back from any tab lands on the map
  // Sessions without an account get a reduced view; the database enforces it (videos + global chat RLS).
  const needsAccount = !user || !!user.is_anonymous
  const [showViewed, setShowViewed] = useState(false)
  useBackClose(() => setShowViewed(false), showViewed)
  const [showAdmin, setShowAdmin] = useState(false)
  const [showVersion, setShowVersion] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [lastPassed, setLastPassed] = useState<string | null>(null)
  const [showPassUndo, setShowPassUndo] = useState(false)
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0)
  // The chat on screen is being read as it arrives, so it never counts as unread.
  const activeMatchId = activeMatch?.match.id ?? null
  const activeMatchIdRef = useRef(activeMatchId)
  useEffect(() => {
    activeMatchIdRef.current = activeMatchId
    if (activeMatchId) setUnreadCounts(prev => { if (!(activeMatchId in prev)) return prev; const next = { ...prev }; delete next[activeMatchId]; return next })
  }, [activeMatchId])
  // App icon badge = the Inbox count. Only once the real count has loaded, so a slow or failed load
  // never wipes the badge the service worker set while the app was closed.
  const unreadLoadedRef = useRef(false)
  useEffect(() => {
    if (user && unreadLoadedRef.current) void setUnreadBadge(totalUnread)
    else if (authReady && !user) void setUnreadBadge(0)
  }, [authReady, user, unreadCounts, totalUnread])

  // Check admin status
  useEffect(() => {
    if (!user) return
    checkIsAdmin().then(({ data }) => { if (data) setIsAdmin(true) })
  }, [user])

  // ── Push notifications: one saved subscription per device ──
  type PushState = 'on' | 'off' | 'blocked' | 'unsupported' | 'ios-install'
  const readPushState = (): PushState =>
    isIosBrowserTab() ? 'ios-install'
    : !pushSupported() ? 'unsupported'
    : Notification.permission === 'denied' ? 'blocked'
    : Notification.permission === 'granted' ? 'on' : 'off'
  const [pushState, setPushState] = useState<PushState>(readPushState)

  const enablePush = useCallback(async () => {
    if (!user) return
    const perm = await requestPushPermission()
    if (perm === 'granted') {
      const sub = await subscribeToPush()
      if (sub) {
        const { error } = await savePushSubscription(user.id, sub)
        if (error) { console.error('[push] save failed', error); showError("Notifications couldn't be turned on. Try again.") }
        void registerWebPush(sub)
      } else showError("Notifications couldn't be turned on on this device.")
    }
    setPushState(readPushState())
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  const disablePush = useCallback(async () => {
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) await Promise.all([deletePushSubscription(sub.endpoint), unregisterWebPush(sub)])
      await unsubscribeFromPush()
    } catch (e) { console.error('[push] disable failed', e) }
    setPushState('off')
  }, [])

  // Re-save this device's subscription on every launch (keys rotate, devices change, old-key subs get replaced)
  useEffect(() => {
    if (!user || readPushState() !== 'on') return
    subscribeToPush().then(sub => {
      if (!sub) return
      savePushSubscription(user.id, sub).then(({ error }) => error && console.error('[push] resave failed', error))
      void registerWebPush(sub)
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  // Ask for alerts at a moment with a reason (see lib/alertAsk). Guests have no email, so this is the only
  // way to bring a new member back once they close the tab.
  const askForAlerts = useCallback((reason: AlertReason, name?: string) => {
    const state = readPushState()
    if (!canAskForAlerts(state, reason)) return
    markAlertAsked(reason)
    setAlertAsk(alertAskCopy(reason, name))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Subscribe to Supabase realtime matches + messages and fire notifications
  useEffect(() => {
    if (!user || !realtimeAuthed) return

    // Unread counts now, and again whenever the app comes back on screen: a sleeping phone or a suspended
    // Home Screen app misses realtime messages, and chats may have been read on another device.
    unreadLoadedRef.current = false
    const loadUnread = () => getUnreadCounts(user.id)
      .then(counts => {
        if (activeMatchIdRef.current) delete counts[activeMatchIdRef.current]
        unreadLoadedRef.current = true
        setUnreadCounts(counts)
      })
      .catch(err => console.warn('[unread] load failed', err))
    void loadUnread()
    const onVisible = () => { if (document.visibilityState === 'visible') void loadUnread() }
    document.addEventListener('visibilitychange', onVisible)

    // New like notification
    const likeSub = supabase.channel(`likes_notify_${user.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'likes',
        filter: `to_user=eq.${user.id}`,
      }, async (payload) => {
        const likerId = payload.new.from_user as string
        const [{ data }, { data: mine }] = await Promise.all([
          supabase.from('profiles').select('name').eq('id', likerId).single(),
          supabase.from('likes').select('from_user').eq('from_user', user.id).eq('to_user', likerId).maybeSingle(),
        ])
        const name = data?.name ?? 'Someone'
        if (mine) notify("🔥 It's a match!", `You and ${name} liked each other. Say hi.`, `like-${likerId}`, '/app?tab=inbox')
        else notify('🔥 New like', `${name} liked you`, `like-${likerId}`, '/app?tab=inbox')
      })
      .subscribe()

    // New message notification (only when not in that chat)
    const msgSub = supabase.channel(`messages_notify_${user.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'messages',
      }, async (payload) => {
        const msg = payload.new
        if (msg.sender_id === user.id) return  // own message
        const { data: match } = await supabase.from('matches').select('user_a,user_b').eq('id', msg.match_id).single()
        if (!match) return
        const isMyMatch = match.user_a === user.id || match.user_b === user.id
        if (!isMyMatch) return
        const senderId = msg.sender_id
        const { data } = await supabase.from('profiles').select('name,emoji').eq('id', senderId).single()
        const name = data?.name ?? 'Someone'
        const emoji = data?.emoji ?? '💬'
        const isSticker = typeof msg.media_url === 'string' && msg.media_url.startsWith('/stickers/') && !msg.content
        notify(`${emoji} ${name}`, isSticker ? 'Sent you a 🍑 tap' : msg.content?.slice(0, 80) || 'Sent you a message', `msg_${msg.match_id}`, '/app?tab=inbox')
        // Update unread count
        if (msg.match_id !== activeMatchIdRef.current) setUnreadCounts(prev => ({ ...prev, [msg.match_id]: (prev[msg.match_id] ?? 0) + 1 }))
      })
      .subscribe()

    return () => {
      unreadLoadedRef.current = false
      document.removeEventListener('visibilitychange', onVisible)
      supabase.removeChannel(likeSub)
      supabase.removeChannel(msgSub)
    }
  }, [user, realtimeAuthed])
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null)
  // Location permission state (drives the "location is blocked" help) and Go Live mode
  const [locStatus, setLocStatus] = useState<LocStatus>('pending')
  // True only in the visit where this person finished onboarding (drives the early alert ask)
  const [justJoined, setJustJoined] = useState(false)
  const [locRetry, setLocRetry] = useState(0)
  const [liveEndsAt, setLiveEndsAt] = useState<number | null>(null)
  const liveRef = useRef(false)
  liveRef.current = liveEndsAt !== null
  const [nearbyDistances, setNearbyDistances] = useState<Map<string, number>>(new Map())
  const [cruisingStatus, setCruisingStatus] = useState<string | null>(null)
  // Saved status expiry (ms) and how long the next status lasts
  const [availUntil, setAvailUntil] = useState<number | null>(null)
  const [availMins, setAvailMins] = useState<AvailMinutes>(60)
  // Saves the status so others see it; optimistic, rolls back if the save fails
  const changeStatus = async (next: string | null, mins: AvailMinutes = availMins) => {
    const prev = { s: cruisingStatus, u: availUntil }
    setCruisingStatus(next)
    if (!next) { setAvailUntil(null); if (!(await clearAvailable())) { setCruisingStatus(prev.s); setAvailUntil(prev.u); showError("Status didn't clear. Try again.") }; return }
    setAvailUntil(Date.now() + mins * 60_000)
    const until = await setAvailable(next, mins)
    if (until) setAvailUntil(until)
    else { setCruisingStatus(prev.s); setAvailUntil(prev.u); showError("Status didn't save. Try again.") }
  }
  // Drop the status locally when it expires (the server clears it too)
  useEffect(() => {
    if (!availUntil) return
    const t = setTimeout(() => { setCruisingStatus(null); setAvailUntil(null) }, Math.max(0, availUntil - Date.now()))
    return () => clearTimeout(t)
  }, [availUntil])

  // ── Ghost Mode ──
  const [isGhost, setIsGhost] = useState(false)
  const [showPrivacy, setShowPrivacy] = useState(false)
  const [showInsights, setShowInsights] = useState(false)
  // Startup lock (PIN on this device): locked on launch, and again after a minute in the background
  const [appLocked, setAppLocked] = useState(() => lockEnabled())
  useEffect(() => watchBackground(() => setAppLocked(true)), [])
  // Ghost Mode is saved so the database can hide you from other people's maps, not just your own screen.
  // Wait until the saved value has loaded so the initial `false` never overwrites it.
  const ghostLoadedRef = useRef(false)
  useEffect(() => {
    if (!user || !ghostLoadedRef.current) return
    supabase.from('profiles').update({ ghost: isGhost }).eq('id', user.id).then(({ error }) => {
      if (error) { console.error('[ghost] save failed', error); showError("Ghost Mode didn't save. Try again.") }
    })
  }, [isGhost, user?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // "Go ghost" shortcut: switch Ghost Mode on only after the saved setting has loaded, so the load can't
  // switch it back off and the effect above saves it like a tap on the toggle.
  const ghostLaunchRef = useRef(LAUNCHED_AS_GHOST)
  useEffect(() => {
    if (!ghostLaunchRef.current || !user || !profileReady || !ghostLoadedRef.current) return
    ghostLaunchRef.current = false
    if (IS_PREMIUM) setIsGhost(true)
  }, [user, profileReady, myProfile])

  // Join live presence while signed in; ghosts watch without being counted
  useEffect(() => {
    if (!user) return
    return startPresence(!isGhost)
  }, [user, isGhost])

  // ── Pulse Rooms (shared: stored in Supabase, visible to every signed-in session) ──
  const pulse = usePulseRooms(realtimeAuthed ? user?.id ?? null : null, myProfile, showError)
  const pulseRooms = pulse.rooms
  const activePulseRoom = pulse.active

  const [showPulseCreate, setShowPulseCreate] = useState(false)

  const handleCreatePulseRoom = () => {
    if (!myProfile?.name) return
    setShowPulseCreate(true)
  }

  const handleConfirmCreateRoom = async (name: string, color: string) => {
    if (await pulse.create(name, color)) setShowPulseCreate(false)
  }
  const handleOpenPulseRoom = pulse.open
  const handlePulseSend = (text: string) => { void pulse.send(text) }

  // ── Empty map: nights at spots nearby, and the "It's early here" card ──
  const nightsApi = useNights(gpsCoords, !!user)
  const [openNightId, setOpenNightId] = useState<string | null>(null)
  const openNight = nightsApi.nights.find(n => n.id === openNightId) ?? null
  const handleOpenNight = useCallback((n: Night) => setOpenNightId(n.id), [])
  const nightCb: Omit<NightCallbacks, 'onOpenRoom'> = { pushOn: pushState === 'on', onEnablePush: () => void enablePush(), onPatch: nightsApi.patch }
  // "Empty" = nobody nearby is online right now (stale pins don't count), once location and the first fetch are done
  const mapIsEmpty = locStatus === 'ok' && !nearbyLoading && !visibleNearby.some(u => u.online)
  // Members seen near you in the last week: an empty map still shows people do come here
  const [weekAgo] = useState(() => Date.now() - 7 * 86_400_000)
  const recentNearby = useMemo(
    () => visibleNearby.filter(u => !('isSeed' in u && u.isSeed) && u.last_seen && new Date(u.last_seen).getTime() > weekAgo).length,
    [visibleNearby, weekAgo],
  )

  useEffect(() => {
    if (!user || !myProfile?.name || mapIsEmpty) return
    const t = setTimeout(() => askForAlerts('idle'), 45_000)
    return () => clearTimeout(t)
  }, [user, myProfile?.name, mapIsEmpty, askForAlerts])

  // New members often leave within a minute of finishing their profile, and many skip location, so
  // the empty-map ping never shows and the 45 s fallback above comes too late. Ask once, a few seconds
  // after joining, unless the empty-map card (which carries its own ping) is on screen. While the OS
  // location prompt is still open, wait longer so the two prompts don't stack.
  useEffect(() => {
    if (!justJoined || !user || mapIsEmpty) return
    const t = setTimeout(() => askForAlerts('idle'), locStatus === 'pending' ? 15_000 : 4_000)
    return () => clearTimeout(t)
  }, [justJoined, user, mapIsEmpty, locStatus, askForAlerts])

  useEffect(() => {
    const min = setTimeout(() => setSplashMinDone(true), 1600)
    // Failsafe: never trap the user on the splash if the network hangs
    const max = setTimeout(() => { setAuthReady(true); setProfileReady(true) }, 5000)
    return () => { clearTimeout(min); clearTimeout(max) }
  }, [])

  // Auth
  useEffect(() => {
    const applySession = (session: Session | null) => {
      setUser(session?.user ?? null)
      const token = session?.access_token ?? null
      if (!token) { setRealtimeAuthed(false); return }
      // Hand the token to the socket before any channel joins, so joins run as this user
      void supabase.realtime.setAuth(token).then(() => setRealtimeAuthed(true))
    }
    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        applySession(session)
        if (!session?.user) setProfileReady(true)
      })
      .catch(() => setProfileReady(true))
      .finally(() => setAuthReady(true))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => applySession(session))
    return () => subscription.unsubscribe()
  }, [])

  // ── Profile load: localStorage → Supabase, with session-loss recovery ──
  useEffect(() => {
    // Show cached profile immediately (no flash)
    const cached = localStorage.getItem('he_local_profile')
    if (cached) {
      try { setMyProfile(JSON.parse(cached)) } catch { /* corrupt cache entry — ignore, Supabase fetch below is the source of truth */ }
    }
  }, [])

  useEffect(() => {
    if (!user) return

    // Fetch from Supabase — source of truth
    Promise.resolve(supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', user.id).maybeSingle()).then(async ({ data, error }) => {
      if (data) {
        // Fresh data from DB — update both state and cache
        setMyProfile(data)
        setIsGhost(!!data.ghost)
        const live = liveStatus(data)
        setCruisingStatus(live)
        setAvailUntil(live && data.available_until ? new Date(data.available_until).getTime() : null)
        // Real age + settings are owner-only; merge them in and keep the time zone current (for quiet hours)
        getMyPrivate().then(priv => {
          if (!priv) return
          const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || priv.tz
          // Keep the fresh time zone in state too, so a later full-profile save can't put the old one back
          setMyProfile(prev => prev ? { ...prev, age: priv.age ?? prev.age, privacy: priv.privacy ?? {}, tz } : prev)
          if (tz && tz !== priv.tz) saveTimezone(user.id, tz)
        })
        localStorage.setItem('he_local_profile', JSON.stringify(data))
        localStorage.setItem('he_profile_user_id', user.id)
      } else if (!error) {
        // No profile for this user ID — check if we have a cached profile to restore
        const cached = localStorage.getItem('he_local_profile')
        const cachedUserId = localStorage.getItem('he_profile_user_id')
        // Covers both a lost session (new anon ID) and an earlier save that never reached the DB
        if (cached && cachedUserId) {
          try {
            // location/created_at/updated_at are stripped: they're stale from the old session and
            // would otherwise overwrite fresh server-assigned values on restore
            const { location: _location, created_at: _createdAt, updated_at: _updatedAt, ...profile } = JSON.parse(cached)
            // A stale status would come back to life on restore; it's set fresh from the picker instead
            delete profile.cruising_status; delete profile.available_until
            const restored = { ...profile, id: user.id, is_anon: false }
            await upsertProfile(restored).then(({ data: saved, error: saveErr }) => {
              if (saveErr || !saved) { console.error('[profile] restore failed', saveErr); showError("Profile didn't sync. Retrying next launch."); return }
              setMyProfile(saved)
              localStorage.setItem('he_local_profile', JSON.stringify(saved))
              localStorage.setItem('he_profile_user_id', user.id)
            })
          } catch { /* corrupt cached profile JSON — nothing to restore, user re-onboards */ }
        }
      }
    }).catch(err => console.error('[profile] load failed', err))
      .finally(() => { ghostLoadedRef.current = true; setProfileReady(true) })
  }, [user])

  // ── GPS: real coords → Supabase + nearby fetch + distance calc ──
  useEffect(() => {
    if (!user) return

    // Haversine distance in meters
    function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
      const R = 6371000
      const dLat = (lat2 - lat1) * Math.PI / 180
      const dLon = (lon2 - lon1) * Math.PI / 180
      const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
    }

    let lastFix: { lat: number; lng: number } | null = null
    let lastSync = { lat: 0, lng: 0, t: 0 }
    const handlePosition = (pos: GeolocationPosition) => {
      setLocStatus('ok')
      const { latitude: lat, longitude: lng } = pos.coords
      // Phone GPS wanders a few meters while standing still; ignore tiny moves
      if (lastFix && haversine(lastFix.lat, lastFix.lng, lat, lng) < 15) return
      lastFix = { lat, lng }
      setGpsCoords({ lat, lng })

      // Sync + refetch at most every 20s (8s while Live) unless the user moved 100m+
      const now = Date.now()
      if (lastSync.t && now - lastSync.t < (liveRef.current ? LIVE_SYNC_MS : NORMAL_SYNC_MS) && haversine(lastSync.lat, lastSync.lng, lat, lng) < 100) return
      lastSync = { lat, lng, t: now }

      // Sync to Supabase (best-effort, don't block UI)
      updateLocation(user.id, lat, lng).catch(() => {})

      // Fetch nearby + compute distances
      fetchNearbyWidening(lat, lng, user.id).then(profiles => {
        if (profiles.length > 0) {
          setNearby(profiles)
          setNearbyLoading(false)
          const dm = new Map<string, number>()
          profiles.forEach(p => {
            if (typeof p.distance_meters === 'number') dm.set(p.id, p.distance_meters)
            else if (p.location?.lat && p.location?.lng) dm.set(p.id, haversine(lat, lng, p.location.lat, p.location.lng))
          })
          setNearbyDistances(dm)
        } else {
          setNearby([])
          setNearbyLoading(false)
        }
      })
    }

    if (!navigator.geolocation) { setLocStatus('unavailable'); setNearby([]); setNearbyLoading(false); return }

    // "Not now" at onboarding: don't fire the OS prompt until they turn location on (LocationBlockedBanner).
    const deferred = locationDeferred()
    if (deferred) { setLocStatus('off'); setNearby([]); setNearbyLoading(false) }
    else {
      // Initial position. code 1 = the person (or the OS) blocked location → show how to fix it
      navigator.geolocation.getCurrentPosition(handlePosition, (err) => {
        setLocStatus(err.code === 1 ? 'denied' : (s => s === 'ok' ? s : 'unavailable'))
        setNearby([]); setNearbyLoading(false)
      }, { enableHighAccuracy: true, timeout: 20000 })
    }

    // Watch for movement — re-fetch nearby every position update
    const watchId = deferred ? null : navigator.geolocation.watchPosition(handlePosition, (err) => { if (err.code === 1) setLocStatus('denied') }, {
      enableHighAccuracy: true, maximumAge: 30000, timeout: 10000,
    })
    // Chrome/Firefox tell us when it's switched back on in settings; Safari needs the Try again button
    const stopPermWatch = watchLocationPermission(state => { if (state === 'granted') setLocRetry(n => n + 1) })
    // While Live, ask for a fresh fix on a timer too (watchPosition only fires on movement)
    const liveTick = setInterval(() => {
      if (!deferred && liveRef.current && document.visibilityState === 'visible') navigator.geolocation.getCurrentPosition(handlePosition, () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 })
    }, LIVE_SYNC_MS)

    // Online = heartbeat while visible. Unmount cleanup alone never runs when a tab is closed or a
    // phone kills the app, which left profiles stuck "online"; the pg_cron sweep
    // (sweep_stale_online) is the authoritative expiry, these writes just keep it fresh.
    const markOnline = () => { if (document.visibilityState === 'visible') setOnline(user.id, true).catch(() => {}) }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') markOnline()
      else setOnline(user.id, false).catch(() => {})
    }
    markOnline()
    const heartbeat = setInterval(markOnline, 60_000)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
      stopPermWatch()
      clearInterval(liveTick)
      clearInterval(heartbeat)
      document.removeEventListener('visibilitychange', onVisibility)
      setOnline(user.id, false).catch(() => {})
    }
  }, [user, locRetry])

  // ── Go Live: screen stays on, auto-ends after 2 h ──
  useEffect(() => {
    if (liveEndsAt === null) return
    let warned = false
    const stop = holdWakeLock(why => { if (!warned) { warned = true; showError(`Live is on, but your phone may still lock the screen (${why}).`) } })
    const end = setTimeout(() => { setLiveEndsAt(null); showError('Live ended after 2 hours') }, Math.max(0, liveEndsAt - Date.now()))
    return () => { stop(); clearTimeout(end) }
  }, [liveEndsAt])
  const toggleLive = () => {
    if (liveEndsAt !== null) { setLiveEndsAt(null); return }
    if (locStatus === 'denied') { showError('Turn location on first — tap Fix it at the top'); return }
    if (locStatus === 'off') { clearLocationDeferred(); setLocRetry(n => n + 1); return } // tap is the opt-in; Live starts once it's on
    setLiveEndsAt(Date.now() + LIVE_MAX_MS)
    setLocRetry(n => n + 1) // fresh fix right away
  }

  // Returns an error message for the onboarding screen, or null once the profile is persisted.
  const handleOnboardingComplete = async (profileData: Partial<Profile>): Promise<string | null> => {
    // A guest session may already exist (started by the photo upload step)
    let currentUser = user ?? (await supabase.auth.getSession()).data.session?.user ?? null
    if (!currentUser) {
      const { data, error: authErr } = await signInAnon()
      if (authErr || !data.user) {
        console.error('[onboarding] anonymous sign-in failed', authErr)
        return "Couldn't start your session. Check your connection and try again."
      }
      currentUser = data.user
    }
    if (currentUser !== user) setUser(currentUser)
    const fullProfile = {
      id: currentUser.id,
      name: profileData.name?.trim() || 'Anonymous',
      age: profileData.age ?? 18,
      role: profileData.role ?? 'Versatile',
      bio: profileData.bio ?? '',
      emoji: profileData.emoji ?? '🔥',
      color: profileData.color ?? C.accent,
      tags: profileData.tags ?? [],
      photo_url: profileData.photo_url ?? null,
      video_url: profileData.video_url ?? null,
      details: profileData.details ?? {},
      // nearby_users hides is_anon profiles; guest accounts must stay visible on the map
      is_anon: false,
      online: true,
      last_seen: new Date().toISOString(),
    }
    const { data, error } = await upsertProfile(fullProfile)
    if (error || !data) {
      console.error('[onboarding] profile save failed', error)
      return "Your profile didn't save. Try again."
    }
    setMyProfile(data)
    localStorage.setItem('he_local_profile', JSON.stringify(data))
    localStorage.setItem('he_profile_user_id', currentUser.id)
    claimStoredReferral().catch(() => {})
    claimSignupSource().catch(() => {})
    setJustJoined(true)
    return null
  }

  const handleMovePin = useCallback((pos: { x: number; y: number }) => { setMyPos(pos) }, [])

  const handleShareProfile = async () => {
    const url = `${window.location.origin}?profile=${user?.id}`
    if (navigator.share) {
      await navigator.share({ title: `${myProfile?.name} on Hole Eaters`, url }).catch(() => {})
    } else {
      await navigator.clipboard.writeText(url).catch(() => {})
      showError('Link copied to clipboard')  // repurpose error toast as info
    }
  }

  const [coverUploading, setCoverUploading] = useState(false)
  const handleCoverPick = async (file: File) => {
    if (!user) return
    if (file.size > 15 * 1024 * 1024) { showError('Cover photo must be under 15MB'); return }
    setCoverUploading(true)
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
    const { url, error } = await uploadMedia(file, `${user.id}/cover/${Date.now()}.${ext}`)
    if (error || !url) { console.error('[cover] upload failed', error); showError(uploadErrorMessage(error, 'photo')); setCoverUploading(false); return }
    await handleProfileSave({ details: { ...(myProfile?.details ?? {}), cover_url: url } })
    setCoverUploading(false)
  }

  const handlePrivacyChange = async (next: Privacy) => {
    if (!user) return
    const prev = myProfile?.privacy ?? {}
    setMyProfile(p => p ? { ...p, privacy: next } : p)
    const { error } = await savePrivacy(user.id, next)
    if (error) { console.error('[privacy] save failed', error); setMyProfile(p => p ? { ...p, privacy: prev } : p); showError("Setting didn't save. Try again.") }
  }

  const handleProfileSave = async (updated: Partial<Profile>) => {
    if (!user) return
    const merged = { ...myProfile, ...updated, id: user.id } as Profile & { id: string }
    const { data, error } = await upsertProfile(merged)
    if (error) { console.error('[profile] save failed', error); showError("Profile didn't save. Try again."); return }
    {
      const saved = data ?? merged
      setMyProfile(saved)
      localStorage.setItem('he_local_profile', JSON.stringify(saved))
      localStorage.setItem('he_profile_user_id', user.id)
    }
  }

  if (appLocked) return (
    <LockScreen theme={PT} check={checkPin} onUnlock={() => setAppLocked(false)}
      onForgot={async () => {
        if (!window.confirm('Sign out and remove the PIN? Guest accounts without an email can\'t be recovered.')) return
        clearPin(); await supabase.auth.signOut().catch(() => {})
        try { localStorage.removeItem('he_local_profile'); localStorage.removeItem('he_profile_user_id') } catch { /* noop */ }
        window.location.reload()
      }} />
  )
  if (!(authReady && profileReady && splashMinDone)) return <Splash />
  if (activeMatch) return <ChatScreen match={activeMatch.match} myId={user!.id} other={activeMatch.other} onBack={() => setActiveMatch(null)} onBlock={handleBlock} myPrivacy={myProfile?.privacy ?? {}} />
  if (showAuth) return <AuthScreen onSuccess={() => setShowAuth(false)} onClose={() => setShowAuth(false)} hasSession={!!user} />
  if (!myProfile?.name) return <Onboarding onComplete={handleOnboardingComplete} onSignIn={() => setShowAuth(true)} />

  const TAB_H = 60

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', maxWidth: 480, margin: '0 auto', height: '100dvh', background: C.bg, fontFamily: SANS, position: 'relative', overflow: 'hidden' }}>
      <style>{GCSS}</style>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <OfflineBanner />

      {/* Header */}
      <header role="banner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 'calc(10px + env(safe-area-inset-top)) 16px 10px', background: C.surface, borderBottom: `1px solid ${C.border}`, flexShrink: 0, zIndex: 200 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <img src="/brand/emblem.webp" alt="" width={28} height={28} style={{ mixBlendMode: 'lighten', flexShrink: 0 }} />
          <div className="he-hide-xnarrow" style={{ fontWeight: 800, fontSize: 14, letterSpacing: 1, whiteSpace: 'nowrap' }}>HOLE EATERS</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
          {/* Ghost Mode Toggle */}
          <button aria-label={isGhost ? "Disable Ghost Mode" : "Enable Ghost Mode"} aria-pressed={isGhost} onClick={() => IS_PREMIUM ? setIsGhost(g => !g) : showError('Ghost Mode is a premium feature 🔒')} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 20, background: isGhost ? 'rgba(100,255,218,0.1)' : C.surf2, border: `1px solid ${isGhost ? C.ghost + '55' : IS_PREMIUM ? C.border2 : C.dim + '33'}`, fontSize: 11, fontWeight: 700, color: isGhost ? C.ghost : IS_PREMIUM ? C.dim : C.dim + '88', transition: 'all 0.2s' }}>
            <span>👻</span>
            <span className="he-hide-narrow" style={{ whiteSpace: 'nowrap' }}>{isGhost ? 'Ghost' : IS_PREMIUM ? 'Go Ghost' : 'Ghost 🔒'}</span>
          </button>

          {cruisingStatus ? (
            <button aria-label={`Clear status ${cruisingStatus}`} title={availUntil ? timeLeft(availUntil) : undefined} onClick={() => changeStatus(null)} style={{ fontSize: 11, color: C.amber, background: `${C.amber}22`, padding: '4px 10px', borderRadius: 20, fontWeight: 700, whiteSpace: 'nowrap', maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis' }}>{cruisingStatus} ✕</button>
          ) : (
            <select aria-label="Set status" onChange={e => e.target.value && changeStatus(e.target.value)} value="" style={{ background: C.surf2, border: `1px solid ${C.border2}`, color: C.dim, padding: '5px 8px', borderRadius: 8, fontSize: 12, outline: 'none' }}>
              <option value="">Status</option>
              {CRUISING.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          <Avatar user={{ ...myProfile, online: true }} size={28} showStatus={false} ghost={isGhost} />
        </div>
      </header>

      {/* Ghost banner */}
      {isGhost && <GhostBanner onDisable={() => setIsGhost(false)} />}
      {(locStatus === 'denied' || locStatus === 'unavailable' || locStatus === 'off') && (screen === 'map' || screen === 'list') && (
        <LocationBlockedBanner theme={LT} status={locStatus} onRetry={() => { clearLocationDeferred(); setLocRetry(n => n + 1) }} />
      )}
      {screen === 'map' && myProfile && <FinishProfileNudge profile={myProfile} onOpen={() => setEditingProfile(true)} />}

      {/* Main */}
      <main id="main-content" aria-label="App content" aria-live="polite" style={{ flex: 1, overflow: screen === 'map' || screen === 'videos' ? 'hidden' : 'auto', display: 'flex', flexDirection: 'column', minHeight: 0, paddingBottom: screen === 'map' ? 0 : `calc(${TAB_H}px + env(safe-area-inset-bottom))` }}>
        {screen === 'map' && (
          <div style={{ flex: 1, position: 'relative', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <MapScreen myProfile={{ ...myProfile, cruising_status: cruisingStatus }} nearby={visibleNearby} myPos={myPos} onMovePin={handleMovePin} onSelectUser={setSelectedUser} isGhost={isGhost} onOpenPulseRoom={handleOpenPulseRoom} pulseRooms={pulseRooms} onCreatePulseRoom={handleCreatePulseRoom} gpsCoords={gpsCoords} isPremium={IS_PREMIUM}
              nights={nightsApi.nights} onOpenNight={handleOpenNight}
              emptyOverlay={mapIsEmpty && (
                <EmptyMapCard coords={gpsCoords} nights={nightsApi.nights} pushState={pushState} recentCount={recentNearby} onEnablePush={enablePush}
                  onInstall={() => setShowInstall(true)} onOpenNight={handleOpenNight} />
              )}
              spotExtra={(spot, close) => (
                <SpotNights spot={spot} nights={nightsApi.nights} theme={ST} isAdmin={isAdmin} onChanged={() => void nightsApi.refresh()}
                  cb={{ ...nightCb, onOpenRoom: id => { close(); handleOpenPulseRoom(id) } }} />
              )} />
            <GoLiveButton theme={LT} live={liveEndsAt !== null} endsAt={liveEndsAt} onToggle={toggleLive} />
          </div>
        )}
        {screen === 'list' && nearbyLoading && <NearbySkeleton />}
        {screen === 'list' && !nearbyLoading && (() => {
          // Collect all unique tags from visible users
          const allTags = [...new Set(visibleNearby.flatMap(u => u.tags ?? []))].sort()
          const availCount = visibleNearby.filter(u => liveStatus(u)).length
          const tagged = activeTagFilter === AVAIL_FILTER
            ? visibleNearby.filter(u => liveStatus(u))
            : activeTagFilter
            ? visibleNearby.filter(u => u.tags?.includes(activeTagFilter))
            : visibleNearby
          // Spotlight (invite reward) rows go first; sort is stable, so everyone else keeps distance order
          const filtered = [...tagged].sort((a, b) => Number(!!b.spotlight) - Number(!!a.spotlight))
          return (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              {/* Tag filter bar */}
              {(allTags.length > 0 || availCount > 0) && (
                <div style={{ display: 'flex', gap: 6, padding: '10px 14px', overflowX: 'auto', borderBottom: `1px solid ${C.border}`, flexShrink: 0, scrollbarWidth: 'none' }}>
                  <button
                    onClick={() => setActiveTagFilter(null)}
                    style={{ padding: '5px 12px', borderRadius: 20, background: !activeTagFilter ? C.accent : C.surf2, color: !activeTagFilter ? '#fff' : C.dim, fontSize: 12, fontWeight: !activeTagFilter ? 700 : 400, whiteSpace: 'nowrap', border: `1px solid ${!activeTagFilter ? C.accent : C.border2}`, flexShrink: 0 }}
                  >All</button>
                  {availCount > 0 && (
                    <button aria-pressed={activeTagFilter === AVAIL_FILTER} onClick={() => setActiveTagFilter(activeTagFilter === AVAIL_FILTER ? null : AVAIL_FILTER)}
                      style={{ padding: '5px 12px', borderRadius: 20, background: activeTagFilter === AVAIL_FILTER ? C.amber : `${C.amber}18`, color: activeTagFilter === AVAIL_FILTER ? '#000' : C.amber, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', border: `1px solid ${C.amber}`, flexShrink: 0 }}
                    >● Available · {availCount}</button>
                  )}
                  {allTags.map(tag => (
                    <button
                      key={tag}
                      onClick={() => setActiveTagFilter(activeTagFilter === tag ? null : tag)}
                      style={{ padding: '5px 12px', borderRadius: 20, background: activeTagFilter === tag ? C.accent : C.surf2, color: activeTagFilter === tag ? '#fff' : C.dim, fontSize: 12, fontWeight: activeTagFilter === tag ? 700 : 400, whiteSpace: 'nowrap', border: `1px solid ${activeTagFilter === tag ? C.accent : C.border2}`, flexShrink: 0 }}
                    >{tag}</button>
                  ))}
                </div>
              )}
              {/* User list */}
              <div style={{ overflowY: 'auto', flex: 1 }}>
                {user && !activeTagFilter && (
                  <>
                    <SecondChances coords={gpsCoords} nearby={visibleNearby} distances={nearbyDistances} onSelect={setSelectedUser} theme={DIS} />
                    <PickedForYou coords={gpsCoords} nearby={visibleNearby} onSelect={setSelectedUser} theme={DIS} />
                  </>
                )}
                {filtered.length === 0 && (
                  <div style={{ textAlign: 'center', padding: 40, color: C.dim }}>
                    <div style={{ fontSize: 28, marginBottom: 8 }}>🏷️</div>
                    <div style={{ fontSize: 14 }}>
                      {activeTagFilter ? `No one nearby with tag "${activeTagFilter === AVAIL_FILTER ? 'Available' : activeTagFilter}"` : 'No one nearby'}
                    </div>
                    {activeTagFilter && (
                      <button onClick={() => setActiveTagFilter(null)} style={{ marginTop: 12, color: C.accent, fontSize: 13 }}>Clear filter</button>
                    )}
                  </div>
                )}
                {filtered.map(u => {
                  const distM = nearbyDistances.get(u.id)
                  const distLabel = distM !== undefined
                    ? (distM < 50 ? 'right here' : distM < 1000 ? `${Math.round(distM / 10) * 10}m` : `${(distM / 1609.34).toFixed(1)}mi`)
                    : null
                  return (
                    <div key={u.id} onClick={() => setSelectedUser(u)} style={{ display: 'flex', gap: 12, padding: '14px 16px', borderBottom: `1px solid ${C.border}`, cursor: 'pointer', background: u.spotlight ? `${SPOTLIGHT_GOLD}0d` : undefined }}>
                      <Avatar user={u} size={50} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700 }}>{u.name}</span>
                          <span style={{ color: C.muted, fontSize: 13 }}>{u.age}</span>
                          {distLabel && (
                            <span style={{ fontSize: 10, color: C.green, background: `${C.green}18`, padding: '2px 7px', borderRadius: 8, fontFamily: FONT, fontWeight: 600 }}>📍 {distLabel}</span>
                          )}
                          <PerkChips spotlight={u.spotlight} founder={u.founder} />
                          <span style={{ marginLeft: 'auto', fontSize: 11, color: u.color, background: `${u.color}22`, padding: '2px 8px', borderRadius: 10 }}>{u.role}</span>
                        </div>
                        <div style={{ fontSize: 13, color: C.dim, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.bio || 'No bio'}</div>
                        {liveStatus(u) && <div style={{ fontSize: 11, color: C.amber, marginTop: 4 }}>● {liveStatus(u)}</div>}
                        {u.tags && u.tags.length > 0 && (
                          <div style={{ display: 'flex', gap: 4, marginTop: 5, flexWrap: 'wrap' }}>
                            {u.tags.slice(0, 4).map(tag => (
                              <span
                                key={tag}
                                onClick={e => { e.stopPropagation(); setActiveTagFilter(activeTagFilter === tag ? null : tag) }}
                                style={{ fontSize: 10, color: activeTagFilter === tag ? C.accent : C.dim, background: activeTagFilter === tag ? `${C.accent}22` : C.surf3, padding: '2px 7px', borderRadius: 8, fontFamily: FONT, cursor: 'pointer', border: `1px solid ${activeTagFilter === tag ? C.accent + '44' : 'transparent'}` }}
                              >{tag}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })()}
        {screen === 'matches' && user && (
          <MatchesScreen userId={user.id} blockedIds={blockedIds} unread={unreadCounts} onOpenProfile={(p) => setSelectedUser(p)} onOpenChat={(match, other) => setActiveMatch({ match, other })} onClearUnread={(id) => setUnreadCounts(prev => { const n = {...prev}; delete n[id]; return n })} />
        )}
        {screen === 'videos' && (needsAccount
          ? <AccountGate theme={VT} title="Videos are members-only." body="Add an email to watch and post videos. Still free, still discreet." onCreate={() => setShowAuth(true)} />
          : <VideoFeed theme={VT} canPost={!!user} />
        )}
        {screen === 'global' && (needsAccount
          ? <AccountGate theme={VT} title="The Buffet is members-only." body="Add an email to read and post in the open chat. Still free, still discreet." onCreate={() => setShowAuth(true)} />
          : <GlobalChat userId={user?.id ?? null} isGhost={isGhost} blockedIds={blockedIds} onBlock={handleBlock} />
        )}
        {screen === 'profile' && (
          <div style={{ overflowY: 'auto' }}>
            {/* Hero: Twitter-style cover + overlapping framed avatar */}
            <div>
              <CoverBanner url={myProfile.details?.cover_url} videoUrl={myProfile.video_url} height={170} accent={myProfile.color ?? C.accent} onPick={handleCoverPick} uploading={coverUploading} />
              <div style={{ padding: '0 20px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -60 }}>
                  <div style={{ position: 'relative', marginLeft: 16, zIndex: 2 }}>
                    {isGhost
                      ? <Avatar user={{ ...myProfile, online: true }} size={112} ghost />
                      : <EnlargeablePhoto person={myProfile}><Avatar user={{ ...myProfile, online: true }} size={112} /></EnlargeablePhoto>}
                    <button aria-label="Change profile photo" onClick={() => setEditingProfile(true)} style={{ position: 'absolute', bottom: 2, right: -2, width: 30, height: 30, borderRadius: '50%', background: C.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, boxShadow: '0 2px 8px rgba(0,0,0,0.5)', zIndex: 3 }}>✏️</button>
                  </div>
                  <button onClick={() => setEditingProfile(true)} style={{ padding: '8px 18px', borderRadius: 20, background: 'transparent', border: `1px solid ${C.border2}`, color: C.text, fontSize: 13, fontWeight: 700 }}>Edit profile</button>
                </div>
                <div style={{ fontWeight: 800, fontSize: 22, marginTop: 14 }}>{myProfile.name}</div>
                <div style={{ color: C.muted, fontSize: 14, marginTop: 2 }}>{myProfile.role} · {myProfile.age}</div>
                {myProfile.bio && <div style={{ fontSize: 14, color: C.text, marginTop: 10, lineHeight: 1.5 }}>{myProfile.bio}</div>}
                {myProfile.tags && myProfile.tags.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                    {myProfile.tags.map(t => <span key={t} style={{ fontSize: 11, color: C.dim, background: C.surf3, padding: '3px 9px', borderRadius: 12, fontFamily: FONT }}>{t}</span>)}
                  </div>
                )}
                <AnthemCard url={myProfile.anthem_url} theme={DT} />
                <ProfileDetailsView details={myProfile.details} theme={DT} />
                <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                  <button onClick={() => setShowViewed(true)} style={{ padding: '9px 18px', borderRadius: 20, background: C.surf2, border: `1px solid ${C.border2}`, color: C.muted, fontSize: 13, fontWeight: 600 }}>👁️ Views</button>
                  <button onClick={handleShareProfile} style={{ padding: '9px 18px', borderRadius: 20, background: C.surf2, border: `1px solid ${C.border2}`, color: C.muted, fontSize: 13, fontWeight: 600 }}>🔗 Share</button>
                  {(!user || user.is_anonymous) && <button onClick={() => setShowAuth(true)} style={{ padding: '9px 18px', borderRadius: 20, background: `${C.purple}22`, border: `1px solid ${C.purple}44`, color: C.purple, fontSize: 13, fontWeight: 700 }}>🔐 Save Account</button>}
                </div>
              </div>
            </div>

            <div style={{ padding: '0 16px 32px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button onClick={() => setShowInsights(true)} style={{ background: C.surf2, border: `1px solid ${C.border}`, borderRadius: 14, padding: '14px 16px', textAlign: 'left' }}>
                  <div style={{ fontSize: 22 }}>📊</div>
                  <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>Insights</div>
                  <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>Who's into you</div>
                </button>
                <button onClick={() => setShowPrivacy(true)} style={{ background: C.surf2, border: `1px solid ${C.border}`, borderRadius: 14, padding: '14px 16px', textAlign: 'left' }}>
                  <div style={{ fontSize: 22 }}>🔒</div>
                  <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>Privacy settings</div>
                  <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>Stealth, lock, hide age…</div>
                </button>
              </div>

              {user && <MyReviewsCard myId={user.id} theme={RT} surface={C.surf2} />}

              {/* Notifications */}
              <div style={{ background: C.surf2, border: `1px solid ${pushState === 'on' ? C.accent + '33' : C.border}`, borderRadius: 14, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 22 }}>🔔</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Notifications</div>
                  <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>
                    {pushState === 'on' ? 'Likes, taps, messages and views'
                      : pushState === 'blocked' ? 'Blocked. Allow notifications for this site in your browser settings.'
                      : pushState === 'ios-install' ? 'Add Hole Eaters to your Home Screen first, then turn this on.'
                      : pushState === 'unsupported' ? "This browser doesn't support notifications."
                      : 'Get pinged for likes, taps and messages'}
                  </div>
                </div>
                {pushState === 'ios-install' && (
                  <button onClick={() => setShowInstall(true)} style={{ padding: '8px 12px', borderRadius: 10, background: C.accent, color: '#fff', fontWeight: 700, fontSize: 12, flexShrink: 0 }}>Show me how</button>
                )}
                {(pushState === 'on' || pushState === 'off') && (
                  <button aria-label={pushState === 'on' ? 'Turn off notifications' : 'Turn on notifications'} aria-pressed={pushState === 'on'} onClick={() => pushState === 'on' ? disablePush() : enablePush()} style={{ width: 44, height: 24, borderRadius: 12, background: pushState === 'on' ? C.accent : C.surf3, border: `1px solid ${pushState === 'on' ? C.accent : C.border2}`, position: 'relative', flexShrink: 0 }}>
                    <div style={{ position: 'absolute', top: 2, left: pushState === 'on' ? 22 : 2, width: 18, height: 18, borderRadius: '50%', background: '#fff', transition: 'left 0.15s' }} />
                  </button>
                )}
              </div>

              {/* Ghost Mode */}
              <div style={{ background: isGhost ? 'rgba(100,255,218,0.06)' : C.surf2, border: `1px solid ${isGhost ? C.ghost + '33' : C.border}`, borderRadius: 14, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 22 }}>👻</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: isGhost ? C.ghost : C.text }}>Ghost Mode</div>
                  <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>Invisible on map · anonymous in chat · reveal on like</div>
                </div>
                <button onClick={() => setIsGhost(g => !g)} style={{ width: 44, height: 24, borderRadius: 12, background: isGhost ? C.ghost : C.surf3, border: 'none', position: 'relative', transition: 'background 0.2s', flexShrink: 0 }}>
                  <div style={{ position: 'absolute', top: 2, left: isGhost ? 22 : 2, width: 20, height: 20, borderRadius: '50%', background: isGhost ? C.bg : C.dim, transition: 'left 0.2s' }} />
                </button>
              </div>

              {/* Cruising Status */}
              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div style={{ fontSize: 11, color: C.dim, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Cruising Status</div>
                  {cruisingStatus && availUntil && <div style={{ fontSize: 11, color: C.amber, fontFamily: FONT }}>{timeLeft(availUntil)}</div>}
                </div>
                <div style={{ fontSize: 12, color: C.dim, marginBottom: 8 }}>People nearby see this on your pin until it runs out.</div>
                <div role="group" aria-label="Status lasts" style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  {AVAIL_DURATIONS.map(m => (
                    <button key={m} aria-pressed={availMins === m} onClick={() => { setAvailMins(m); if (cruisingStatus) changeStatus(cruisingStatus, m) }}
                      style={{ flex: 1, padding: '7px 0', borderRadius: 10, background: availMins === m ? `${C.amber}18` : C.surf2, border: `1px solid ${availMins === m ? C.amber : C.border}`, color: availMins === m ? C.amber : C.dim, fontSize: 12, fontWeight: 700, fontFamily: FONT }}>{durationLabel(m)}</button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {CRUISING.map(s => (
                    <button key={s} aria-pressed={cruisingStatus === s} onClick={() => changeStatus(cruisingStatus === s ? null : s)} style={{ padding: '11px 16px', borderRadius: 12, background: cruisingStatus === s ? `${C.amber}18` : C.surf2, border: `1px solid ${cruisingStatus === s ? C.amber : C.border}`, color: cruisingStatus === s ? C.amber : C.text, fontWeight: cruisingStatus === s ? 700 : 400, textAlign: 'left', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8, transition: 'all 0.15s' }}>
                      {cruisingStatus === s && <span style={{ fontSize: 10, width: 6, height: 6, borderRadius: '50%', background: C.amber, display: 'inline-block' }} />}
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Invite */}
              <InviteBanner name={myProfile?.name} theme={{ surf2: C.surf2, surf3: C.surf3, border: C.border, accent: C.accent, dim: C.dim, font: FONT }} />

              {/* GPS Status */}
              <div style={{ background: C.surf2, border: `1px solid ${C.border}`, borderRadius: 12, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 16 }}>{gpsCoords ? '📍' : '📍'}</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{gpsCoords ? 'Location active' : 'No GPS signal'}</div>
                  <div style={{ fontSize: 11, color: C.dim, marginTop: 1 }}>{gpsCoords ? 'Others see your rough area, never your exact spot' : 'Allow location for real proximity'}</div>
                </div>
                <div style={{ marginLeft: 'auto', width: 8, height: 8, borderRadius: '50%', background: gpsCoords ? C.green : C.dim, animation: gpsCoords ? 'pulse 2s infinite' : 'none' }} />
              </div>

              {/* App info */}
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setShowVersion(true)} style={{ flex: 1, padding: '10px', borderRadius: 12, background: C.surf2, border: `1px solid ${C.border}`, color: C.dim, fontSize: 12, fontFamily: FONT }}>
                  v{APP_VERSION} — What's new
                </button>
                {isAdmin && (
                  <button onClick={() => setShowAdmin(true)} style={{ flex: 1, padding: '10px', borderRadius: 12, background: `${C.amber}18`, border: `1px solid ${C.amber}44`, color: C.amber, fontSize: 12, fontWeight: 700 }}>
                    ⚙️ Admin
                  </button>
                )}
              </div>

              {/* Active Pulse Rooms */}
              {pulseRooms.filter(r => Date.now() < r.expiresAt).length > 0 && (
                <div>
                  <div style={{ fontSize: 11, color: C.dim, marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Active Pulse Rooms</div>
                  {pulseRooms.filter(r => Date.now() < r.expiresAt).map(room => (
                    <div key={room.id} onClick={() => { handleOpenPulseRoom(room.id); setScreen('map') }} style={{ padding: '12px 16px', borderRadius: 12, background: `${room.pulseColor}11`, border: `1px solid ${room.pulseColor}33`, marginBottom: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 16 }}>📡</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: room.pulseColor }}>{room.name}</div>
                        <div style={{ fontSize: 11, color: C.dim }}>{room.memberIds.length} in room · {new Date(room.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                      </div>
                      <span style={{ color: C.muted, fontSize: 16 }}>›</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom nav */}
      <nav aria-label="Main navigation" style={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, height: `calc(${TAB_H}px + env(safe-area-inset-bottom))`, boxSizing: 'border-box', background: C.surface, borderTop: `1px solid ${C.border}`, display: 'flex', zIndex: 200, paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {([
          { id: 'map', label: 'Map', icon: '📍' },
          { id: 'list', label: 'Nearby', icon: '👥' },
          { id: 'videos', label: 'Videos', icon: '🎬' },
          { id: 'global', label: 'The Buffet', icon: '🔥' },
          { id: 'matches', label: 'Inbox', icon: '💬', badge: totalUnread > 0 ? totalUnread : 0 },
          { id: 'profile', label: 'Me', icon: '👤' },
        ] as { id: Screen; label: string; icon: string; badge?: number }[]).map(tab => (
          <button key={tab.id} aria-label={tab.label} aria-current={screen === tab.id ? "page" : undefined} onClick={() => setScreen(tab.id)} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, color: screen === tab.id ? (isGhost && tab.id === 'global' ? C.ghost : C.accent) : C.dim, background: 'none', transition: 'color 0.15s', position: 'relative' }}>
            <div style={{ position: 'relative', display: 'inline-block' }}>
              <span aria-hidden="true" style={{ fontSize: screen === tab.id ? 21 : 20 }}>{tab.icon}</span>
              {!!tab.badge && tab.badge > 0 && <div style={{ position: 'absolute', top: -4, right: -8, background: C.accent, color: '#fff', borderRadius: 10, fontSize: 9, fontWeight: 800, minWidth: 16, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px' }}>{tab.badge > 99 ? '99+' : tab.badge}</div>}
            </div>
            <span style={{ fontSize: 9, fontWeight: screen === tab.id ? 700 : 400 }}>{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* Profile drawer */}
      {selectedUser && (() => {
        // Log view when drawer opens (non-seed profiles only)
        if (user && !selectedUser.isSeed) {
          logProfileView(user.id, selectedUser.id).catch(() => {})
        }
        return (
        <ProfileDrawer
          user={selectedUser as SeedWithAI | (Profile & { isSeed?: false })}
          myId={user?.id ?? ''}
          onClose={() => setSelectedUser(null)}
          onLike={() => {
            if (!user || selectedUser.isSeed) return
            likeUser(user.id, selectedUser.id).then(({ error }) => {
              // 23505 = already liked; treat as success
              if (error && error.code !== '23505') { console.error('[like] failed', error); showError("Like didn't send. Try again."); return }
              const liked = selectedUser
              isMutualMatch(user.id, liked.id).then(mutual => {
                showError(mutual ? `🔥 It's a match with ${liked.name}! Say hi.` : `🔥 You liked ${liked.name}`)  // error toast doubles as info toast app-wide
                askForAlerts(mutual ? 'chat' : 'like', liked.name)
              })
            })
            if (isGhost) setIsGhost(false)
          }}
          onMessage={() => {
            if (user) {
              const other = selectedUser as Profile
              startConversation(user.id, other.id).then(({ data, error }) => {
                if (error || !data) { console.error('[chat] start failed', error); showError("Couldn't open chat. Try again."); return }
                setSelectedUser(null)
                setActiveMatch({ match: data as Match, other })
                askForAlerts('chat', other.name)
              })
            }
          }}
          onTap={(url) => {
            if (!user) return
            const other = selectedUser as Profile
            startConversation(user.id, other.id).then(async ({ data, error }) => {
              if (error || !data) { console.error('[tap] start failed', error); showError("Tap didn't send. Try again."); return }
              try { await sendSecure((data as Match).id, user.id, other.id, { s: url }) }
              catch (e) {
                if (e instanceof NoKeysError) showError(`🔒 ${other.name} needs to open Hole Eaters once before you can send them a tap.`)
                else { console.error('[tap] send failed', e); showError("Tap didn't send. Try again.") }
                return
              }
              showError(`🍑 Tap sent to ${other.name}`)  // error toast doubles as info toast app-wide
              askForAlerts('tap', other.name)
            })
          }}
          onBlock={handleBlock}
          onPass={handlePass}
        />
        )
      })()}

      {/* Pass undo toast */}
      {showPassUndo && (
        <div style={{ position: 'fixed', bottom: 76, left: 12, right: 12, zIndex: 500, animation: 'slideUp 0.2s ease' }}>
          <div style={{ background: C.surf2, border: `1px solid ${C.border2}`, borderRadius: 14, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
            <span style={{ fontSize: 16 }}>✕</span>
            <div style={{ flex: 1, fontSize: 13, color: C.muted }}>Passed</div>
            <button onClick={handleUndoPass} style={{ padding: '6px 14px', borderRadius: 8, background: C.accent, color: '#fff', fontWeight: 700, fontSize: 13 }}>Undo</button>
          </div>
        </div>
      )}

      {/* Admin dashboard */}
      {showAdmin && <AdminDashboard onClose={() => setShowAdmin(false)} />}
      {showInsights && <Insights theme={PT} onClose={() => setShowInsights(false)} />}
      {showPrivacy && (
        <PrivacySettings theme={PT} privacy={myProfile?.privacy ?? {}} notifyPreviews={!!myProfile?.notify_previews} ghost={isGhost}
          blockedIds={[...blockedIds].filter(id => UUID_RE.test(id))} onUnblock={handleUnblock} onBlock={handleBlock}
          onChange={handlePrivacyChange} onNotifyPreviews={on => handleProfileSave({ notify_previews: on })} onGhost={setIsGhost}
          onClose={() => setShowPrivacy(false)}
          onDeleted={async () => {
            // Account is already gone server-side; wipe every local trace and land on the public page.
            clearPin(); await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
            try { localStorage.clear(); sessionStorage.clear() } catch { /* private mode */ }
            window.location.replace('/?home&deleted=1')
          }} />
      )}

      {/* Version / changelog */}
      {showVersion && <VersionScreen onClose={() => setShowVersion(false)} />}

      {/* Profile Editor modal */}
      {editingProfile && myProfile && (
        <ProfileEditor
          profile={myProfile}
          onSave={handleProfileSave}
          onClose={() => setEditingProfile(false)}
        />
      )}

      {/* Pulse Room create modal */}
      {showPulseCreate && myProfile && (
        <PulseRoomCreateModal myProfile={myProfile} onConfirm={handleConfirmCreateRoom} onCancel={() => setShowPulseCreate(false)} />
      )}

      {openNight && (
        <NightSheet night={openNight} theme={ST} isAdmin={isAdmin} onClose={() => setOpenNightId(null)}
          onRemoved={() => { setOpenNightId(null); void nightsApi.refresh() }}
          cb={{ ...nightCb, onOpenRoom: id => { setOpenNightId(null); handleOpenPulseRoom(id); setScreen('map') } }} />
      )}

      {/* Pulse Room overlay */}
      {activePulseRoom && Date.now() < activePulseRoom.expiresAt && myProfile && (
        <PulseRoomOverlay room={activePulseRoom} myProfile={{ ...myProfile, id: user?.id ?? 'anon' }} onClose={() => pulse.close()} onSend={handlePulseSend} blockedIds={blockedIds} onBlock={handleBlock} />
      )}

      {/* Error toasts */}
      <ErrorToastContainer />

      {/* In-app notifications */}
      <InAppToastContainer />

      {/* Upgrade banner for anon users */}
      {user && (user as User & { is_anonymous?: boolean }).is_anonymous && screen !== 'profile' && <UpgradeBanner isAnon={true} />}

      {/* Who viewed me drawer */}
      {showViewed && user && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 600, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} onClick={() => setShowViewed(false)} />
          <div style={{ position: 'relative', background: C.surf2, borderRadius: '22px 22px 0 0', maxHeight: '85vh', overflow: 'auto', animation: 'slideUp 0.25s ease' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: `1px solid ${C.border}` }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>👁️ Who Viewed You</div>
              <NavButton kind="close" label="Close" onClick={() => setShowViewed(false)} />
            </div>
            <ViewedMeScreen userId={user.id} />
          </div>
        </div>
      )}

      {/* Push permission prompt */}
      {alertAsk && <PushPermissionPrompt title={alertAsk.title} body={alertAsk.body} iosInstall={readPushState() === 'ios-install'}
        onEnable={enablePush} onInstall={() => setShowInstall(true)} onDone={() => setAlertAsk(null)} />}

      {/* PWA Install */}
      <InstallPrompt theme={{ accent: C.accent, surface: C.surface, surf3: C.surf3, border: C.border2, text: C.text, muted: C.muted, dim: C.dim }} open={showInstall} onClose={() => setShowInstall(false)} />
    </div>
  )
}

// ─── PWA Install Banner ───────────────────────────────────────────────────────
