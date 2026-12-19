import React, { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Star,
  User,
  Video,
} from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import type {
  ChecklistTaskItem,
  ContactPreviewItem,
  ManagerActionCard,
  ManagerActionCardStatus,
  MapsPlaceItem,
} from '../../types/chat';
import type { GoogleServiceId } from '../../types/workspace';
import {
  createCalendarEventWithMeet,
  createGoogleTasksChecklist,
  createMeetSpace,
  createWorkspaceFile,
  saveGmailDraft,
  sendChatMessage,
  sendGmailMessage,
  toggleGoogleTaskCompletion,
} from '../../services/workspaceActions';
import { getSafeExternalUrl } from '../../utils/chatStreamParser';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';
import type { PendingConfirmationRequest } from './ActionConfirmationModal';

interface ActionCardRendererProps {
  card: ManagerActionCard;
  index?: number;
  onRequestConfirmation: (req: PendingConfirmationRequest) => void;
  onRecordActivity?: (entry: {
    serviceId: GoogleServiceId;
    actionLabel: string;
    status: 'completed' | 'draft' | 'paused' | 'error';
    detail: string;
    url?: string;
  }) => void;
}

const SERVICE_ACCENT_TINTS: Record<GoogleServiceId, string> = {
  gmail: 'bg-[#FCE8E6]/45 dark:bg-[#EA4335]/10',
  calendar: 'bg-[#E8F0FE]/55 dark:bg-[#4285F4]/10',
  meet: 'bg-[#E6F4EA]/55 dark:bg-[#34A853]/10',
  chat: 'bg-[#E6F4EA]/50 dark:bg-[#34A853]/10',
  contacts: 'bg-[#E8F0FE]/50 dark:bg-[#4285F4]/10',
  drive: 'bg-[#FEF7E0]/50 dark:bg-[#FBBC04]/10',
  docs: 'bg-[#E8F0FE]/55 dark:bg-[#4285F4]/10',
  sheets: 'bg-[#E6F4EA]/55 dark:bg-[#34A853]/10',
  slides: 'bg-[#FEF7E0]/55 dark:bg-[#FBBC04]/10',
  forms: 'bg-[#F3E8FD]/60 dark:bg-[#9334E6]/12',
  keep: 'bg-[#FEF7E0]/60 dark:bg-[#FBBC04]/12',
  tasks: 'bg-[#E8F0FE]/55 dark:bg-[#4285F4]/10',
  maps: 'bg-[#E6F4EA]/50 dark:bg-[#34A853]/10',
};

function renderStatusBadge(status: ManagerActionCardStatus) {
  switch (status) {
    case 'done':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[11px] font-medium text-[#137333] dark:bg-[#34A853]/20 dark:text-[#81C995]">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          Done
        </span>
      );
    case 'found':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-medium text-[#1967D2] dark:bg-[#4285F4]/20 dark:text-[#8AB4F8]">
          Found
        </span>
      );
    case 'draft_ready':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-active-pill)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-on-active-pill)]">
          Draft Ready
        </span>
      );
    case 'error':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-[11px] font-medium text-[#A50E0E] dark:bg-[#EA4335]/20 dark:text-[#F2B8B5]">
          Error
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-pill)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
          Pending
        </span>
      );
  }
}

export const ActionCardRenderer: React.FC<ActionCardRendererProps> = ({
  card,
  index = 0,
  onRequestConfirmation,
  onRecordActivity,
}) => {
  const { accessToken, isWorkspaceConnected, signInWithGoogle, refreshServiceSummary } =
    useServices();

  const [status, setStatus] = useState<ManagerActionCardStatus>(card.status);
  const [deepLinkUrl, setDeepLinkUrl] = useState<string>(card.deepLinkUrl);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    card.resultMessage ? { kind: 'success', text: card.resultMessage } : null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline editable state for Gmail Draft
  const [gmailTo, setGmailTo] = useState<string>(String(card.payload.to ?? ''));
  const [gmailCc, setGmailCc] = useState<string>(String(card.payload.cc ?? ''));
  const [gmailSubject, setGmailSubject] = useState<string>(
    String(card.payload.subject ?? card.title)
  );
  const [gmailBody, setGmailBody] = useState<string>(String(card.payload.body ?? ''));

  // Inline editable state for Calendar Event & Meet
  const [eventSummary, setEventSummary] = useState<string>(
    String(card.payload.summary ?? card.title)
  );
  const [eventDate, setEventDate] = useState<string>(String(card.payload.date ?? ''));
  const [eventStart, setEventStart] = useState<string>(String(card.payload.startTime ?? '10:00'));
  const [eventEnd, setEventEnd] = useState<string>(String(card.payload.endTime ?? '10:30'));
  const [eventLocation, setEventLocation] = useState<string>(String(card.payload.location ?? ''));
  const [eventAttendees, setEventAttendees] = useState<string>(
    Array.isArray(card.payload.attendees)
      ? (card.payload.attendees as string[]).join(', ')
      : ''
  );
  const [includeMeet, setIncludeMeet] = useState<boolean>(Boolean(card.payload.includeMeet));
  const [meetUrl, setMeetUrl] = useState<string>(String(card.payload.meetUrl ?? ''));

  // Inline editable state for Chat Message
  const [chatSpaceId, setChatSpaceId] = useState<string>(String(card.payload.spaceId ?? ''));
  const [chatText, setChatText] = useState<string>(String(card.payload.messageText ?? ''));

  // Inline editable state for Workspace File (Drive / Docs / Sheets / Slides / Forms)
  const [fileTitle, setFileTitle] = useState<string>(
    String(card.payload.title ?? card.title)
  );
  const [fileContentDraft, setFileContentDraft] = useState<string>(
    String(card.payload.contentDraft ?? '')
  );

  // Inline editable state for Keep Note
  const [keepTitle, setKeepTitle] = useState<string>(String(card.payload.title ?? card.title));
  const [keepBody, setKeepBody] = useState<string>(String(card.payload.body ?? ''));
  const [keepPinned, setKeepPinned] = useState<boolean>(Boolean(card.payload.pinned));
  const [keepItems, setKeepItems] = useState<ChecklistTaskItem[]>(
    Array.isArray(card.payload.checklistItems)
      ? (card.payload.checklistItems as ChecklistTaskItem[])
      : []
  );

  // Inline editable state for Tasks Checklist
  const [tasksList, setTasksList] = useState<ChecklistTaskItem[]>(
    Array.isArray(card.payload.tasks) ? (card.payload.tasks as ChecklistTaskItem[]) : []
  );
  const [newTaskDraft, setNewTaskDraft] = useState<string>('');

  const handleCopyText = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const runLiveWorkspaceAction = async (
    actionLabel: string,
    targetServices: GoogleServiceId[],
    executor: (token: string) => Promise<{
      ok: boolean;
      message: string;
      url?: string;
      extra?: Record<string, unknown>;
    }>,
    tokenOverride?: string | null
  ) => {
    const token = tokenOverride ?? accessToken;
    if (!token) {
      setFeedback({
        kind: 'error',
        text: 'Please sign in with Google Workspace to run this action.',
      });
      return;
    }

    const result = await executor(token);
    if (result.ok) {
      setStatus('done');
      if (result.url) setDeepLinkUrl(result.url);
      if (typeof result.extra?.meetUrl === 'string' && result.extra.meetUrl) {
        setMeetUrl(result.extra.meetUrl);
      }
      setFeedback({ kind: 'success', text: result.message });
      onRecordActivity?.({
        serviceId: card.serviceId,
        actionLabel,
        status: 'completed',
        detail: result.message,
        url: result.url,
      });
      // Sync live Connected Services Hub & Service Peek Drawer after a write mutation
      for (const svcId of targetServices) {
        void refreshServiceSummary(svcId, { force: true });
      }
    } else {
      setFeedback({ kind: 'error', text: result.message });
      onRecordActivity?.({
        serviceId: card.serviceId,
        actionLabel,
        status: 'error',
        detail: result.message,
      });
    }
  };

  const requestConfirmedWorkspaceAction = (config: {
    title: string;
    description: string;
    details: Array<{ label: string; value: string }>;
    confirmLabel: string;
    actionLabel: string;
    targetServices: GoogleServiceId[];
    executor: (token: string) => Promise<{
      ok: boolean;
      message: string;
      url?: string;
      extra?: Record<string, unknown>;
    }>;
  }) => {
    onRequestConfirmation({
      serviceId: card.serviceId,
      title: config.title,
      description: config.description,
      details: config.details,
      confirmLabel: config.confirmLabel,
      requiresSignIn: !isWorkspaceConnected,
      onConfirm: async () => {
        await runLiveWorkspaceAction(
          config.actionLabel,
          config.targetServices,
          config.executor
        );
      },
      onSignInAndRun: async () => {
        const signedIn = await signInWithGoogle();
        if (!signedIn) return;
        // Re-read token via dynamic import helper to avoid stale closure
        const { getAccessToken } = await import('../../services/googleAuth');
        const freshToken = getAccessToken();
        if (freshToken) {
          await runLiveWorkspaceAction(
            config.actionLabel,
            config.targetServices,
            config.executor,
            freshToken
          );
        }
      },
    });
  };

  const safeOpenUrl = getSafeExternalUrl(deepLinkUrl) || 'https://workspace.google.com';
  const accentTint = SERVICE_ACCENT_TINTS[card.serviceId] || 'bg-[var(--surface-tonal)]';

  // Full-width layout for rich interactive draft cards; 2-col friendly for compact cards
  const isWideCard =
    card.type === 'gmail_draft' && card.payload.mode === 'draft' ||
    (card.type === 'workspace_file' &&
      card.serviceId === 'sheets' &&
      Array.isArray(card.payload.sheetHeaders) &&
      (card.payload.sheetHeaders as string[]).length > 0);

  return (
    <section
      aria-label={`${card.title} action card`}
      style={{ animationDelay: `${Math.min(index * 55, 220)}ms` }}
      className={`animate-card-enter flex flex-col overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-elevated)] shadow-2xs transition-shadow duration-200 hover:shadow-[var(--shadow-card-hover)] ${
        isWideCard ? 'sm:col-span-2' : ''
      }`}
    >
      {/* Shared Unified Google-Style Card Chrome */}
      <div
        className={`flex items-start justify-between gap-2.5 border-b border-[var(--border-hairline)] px-4 py-3 ${accentTint}`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] shadow-2xs">
            <GoogleServiceIcon serviceId={card.serviceId} size={18} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-display text-[13.5px] font-semibold text-[var(--text-primary)]">
              {card.title}
            </h3>
            {card.subtitle && (
              <p className="truncate text-[11.5px] text-[var(--text-secondary)]">
                {card.subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {renderStatusBadge(status)}
        </div>
      </div>

      {/* Tailored Service Preview Body */}
      <div className="flex flex-1 flex-col gap-3 p-4 text-xs text-[var(--text-primary)]">
        {/* 1. GOOGLE MAPS PLACE / ROUTE CARD */}
        {card.type === 'maps_place' && (
          <div className="space-y-2.5">
            {((card.payload.places as MapsPlaceItem[]) ?? []).map((place, idx) => {
              const placeUrl = getSafeExternalUrl(place.mapUrl);
              return (
                <div
                  key={`${place.name}_${idx}`}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/65 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display text-xs font-semibold text-[var(--text-primary)]">
                        {place.name}
                      </p>
                      {place.address && (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                          <MapPin className="h-3 w-3 shrink-0 text-[#EA4335]" aria-hidden="true" />
                          <span className="truncate">{place.address}</span>
                        </p>
                      )}
                    </div>
                    {place.rating && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#FEF7E0] px-2 py-0.5 text-[11px] font-semibold text-[#B06000] dark:bg-[#FBBC04]/20 dark:text-[#FDD663]">
                        <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                        {place.rating}
                      </span>
                    )}
                  </div>

                  {place.distanceOrEta && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{place.distanceOrEta}</span>
                    </p>
                  )}

                  {place.reviewSnippet && (
                    <p className="mt-1.5 line-clamp-2 text-[11px] italic text-[var(--text-secondary)]">
                      “{place.reviewSnippet}”
                    </p>
                  )}

                  {placeUrl && (
                    <a
                      href={placeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--google-blue)] hover:underline"
                    >
                      <span>View on Google Maps</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 2. GOOGLE CALENDAR & MEET EVENT CARD */}
        {card.type === 'calendar_event' && card.payload.mode === 'draft' && (
          <div className="space-y-2.5">
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Event title</span>
              <input
                type="text"
                value={eventSummary}
                onChange={(e) => setEventSummary(e.target.value)}
                aria-label="Event title"
                className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Date</span>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  aria-label="Event date"
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Start</span>
                <input
                  type="time"
                  value={eventStart}
                  onChange={(e) => setEventStart(e.target.value)}
                  aria-label="Start time"
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">End</span>
                <input
                  type="time"
                  value={eventEnd}
                  onChange={(e) => setEventEnd(e.target.value)}
                  aria-label="End time"
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Attendees</span>
                <input
                  type="text"
                  value={eventAttendees}
                  onChange={(e) => setEventAttendees(e.target.value)}
                  placeholder="name@company.com"
                  aria-label="Event attendees"
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Location</span>
                <input
                  type="text"
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  placeholder="Optional venue"
                  aria-label="Event location"
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
                />
              </label>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={includeMeet}
                onChange={(e) => setIncludeMeet(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--google-blue)]"
              />
              <Video className="h-3.5 w-3.5 text-[#34A853]" aria-hidden="true" />
              <span>Attach Google Meet video conferencing link</span>
            </label>

            {meetUrl && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#34A853]/30 bg-[#E6F4EA]/70 px-3 py-2 dark:bg-[#34A853]/15">
                <a
                  href={getSafeExternalUrl(meetUrl) || 'https://meet.google.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#188038] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#137333]"
                >
                  <Video className="h-3 w-3" aria-hidden="true" />
                  <span>Join Meet</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyText('cal_meet', meetUrl)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-tonal)]"
                >
                  {copiedId === 'cal_meet' ? (
                    <>
                      <Check className="h-3 w-3 text-[#34A853]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  requestConfirmedWorkspaceAction({
                    title: includeMeet ? 'Create Calendar Event & Meet?' : 'Create Calendar Event?',
                    description:
                      'This will schedule the event on your primary Google Calendar and send invites to any listed attendees.',
                    details: [
                      { label: 'Event', value: eventSummary || 'Workspace Sync' },
                      { label: 'When', value: `${eventDate} · ${eventStart}–${eventEnd}` },
                      ...(eventAttendees.trim()
                        ? [{ label: 'Attendees', value: eventAttendees.trim() }]
                        : []),
                      { label: 'Video', value: includeMeet ? 'Google Meet link attached' : 'None' },
                    ],
                    confirmLabel: includeMeet ? 'Create Event & Meet' : 'Create Event',
                    actionLabel: includeMeet ? 'Created Calendar Event & Meet' : 'Created Calendar Event',
                    targetServices: includeMeet ? ['calendar', 'meet'] : ['calendar'],
                    executor: (token) =>
                      createCalendarEventWithMeet(token, {
                        summary: eventSummary,
                        date: eventDate,
                        startTime: eventStart,
                        endTime: eventEnd,
                        location: eventLocation,
                        description: String(card.payload.description ?? ''),
                        attendees: eventAttendees
                          .split(',')
                          .map((a) => a.trim())
                          .filter(Boolean),
                        includeMeet,
                      }),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--google-blue-strong)] dark:text-[#041E49]"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{includeMeet ? 'Create Event & Meet' : 'Create Event'}</span>
              </button>
            </div>
          </div>
        )}

        {card.type === 'calendar_event' && card.payload.mode === 'list' && (
          <div className="space-y-2">
            {(
              (card.payload.events as Array<{
                id: string;
                summary: string;
                start: string;
                meetUrl?: string;
                eventUrl?: string;
              }>) ?? []
            ).map((ev) => (
              <div
                key={ev.id || ev.summary}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/65 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--text-primary)]">{ev.summary}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {ev.start ? new Date(ev.start).toLocaleString() : 'Scheduled'}
                  </p>
                </div>
                {ev.meetUrl && (
                  <a
                    href={getSafeExternalUrl(ev.meetUrl) || 'https://meet.google.com'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#188038] px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    <Video className="h-3 w-3" aria-hidden="true" />
                    <span>Join</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 3. STANDALONE GOOGLE MEET CARD */}
        {card.type === 'meet_link' && (
          <div className="space-y-2.5">
            {Boolean(card.payload.agenda) && (
              <p className="leading-relaxed text-[var(--text-secondary)]">
                {String(card.payload.agenda)}
              </p>
            )}

            {meetUrl ? (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={getSafeExternalUrl(meetUrl) || 'https://meet.google.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#188038] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#137333]"
                >
                  <Video className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Join Meet</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyText('meet_only', meetUrl)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                >
                  {copiedId === 'meet_only' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#34A853]" aria-hidden="true" />
                      <span>Copied Link</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  requestConfirmedWorkspaceAction({
                    title: 'Create Google Meet Room?',
                    description:
                      'This will generate a live Google Meet video link under your Google Workspace account.',
                    details: [{ label: 'Meeting', value: card.title }],
                    confirmLabel: 'Create Meet Link',
                    actionLabel: 'Created Google Meet Space',
                    targetServices: ['meet'],
                    executor: (token) => createMeetSpace(token),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--google-blue-strong)] dark:text-[#041E49]"
              >
                <Video className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create Meet Room</span>
              </button>
            )}
          </div>
        )}

        {/* 4. GMAIL INTERACTIVE DRAFT OR SEARCH RESULTS */}
        {card.type === 'gmail_draft' && card.payload.mode === 'draft' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">To</span>
                <input
                  type="text"
                  value={gmailTo}
                  onChange={(e) => setGmailTo(e.target.value)}
                  placeholder="recipient@example.com"
                  aria-label="Email recipient"
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Subject</span>
                <input
                  type="text"
                  value={gmailSubject}
                  onChange={(e) => setGmailSubject(e.target.value)}
                  aria-label="Email subject"
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
                />
              </label>
            </div>

            {gmailCc && (
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Cc</span>
                <input
                  type="text"
                  value={gmailCc}
                  onChange={(e) => setGmailCc(e.target.value)}
                  aria-label="Email CC"
                  className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
                />
              </label>
            )}

            <label className="block">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Message body</span>
              <textarea
                rows={4}
                value={gmailBody}
                onChange={(e) => setGmailBody(e.target.value)}
                aria-label="Email message body"
                className="mt-1 w-full resize-y rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() =>
                  requestConfirmedWorkspaceAction({
                    title: 'Send Email via Gmail?',
                    description:
                      'Please review the recipient and subject carefully. Confirming will immediately send this email from your Gmail account.',
                    details: [
                      { label: 'To', value: gmailTo || '(Missing recipient)' },
                      { label: 'Subject', value: gmailSubject || '(No subject)' },
                    ],
                    confirmLabel: 'Send Email',
                    actionLabel: 'Sent Gmail Message',
                    targetServices: ['gmail'],
                    executor: (token) =>
                      sendGmailMessage(token, {
                        to: gmailTo,
                        cc: gmailCc,
                        subject: gmailSubject,
                        body: gmailBody,
                      }),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--google-blue-strong)] dark:text-[#041E49]"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  requestConfirmedWorkspaceAction({
                    title: 'Save to Gmail Drafts?',
                    description:
                      'This will save your editable message inside your Gmail Drafts folder without sending it.',
                    details: [
                      { label: 'To', value: gmailTo || 'Not specified yet' },
                      { label: 'Subject', value: gmailSubject || '(No subject)' },
                    ],
                    confirmLabel: 'Save Draft',
                    actionLabel: 'Saved Gmail Draft',
                    targetServices: ['gmail'],
                    executor: (token) =>
                      saveGmailDraft(token, {
                        to: gmailTo,
                        cc: gmailCc,
                        subject: gmailSubject,
                        body: gmailBody,
                      }),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Draft</span>
              </button>
            </div>
          </div>
        )}

        {card.type === 'gmail_draft' && card.payload.mode === 'search_results' && (
          <div className="space-y-2">
            {(
              (card.payload.messages as Array<{
                id: string;
                subject: string;
                from: string;
                snippet?: string;
                url?: string;
              }>) ?? []
            ).map((msg) => (
              <a
                key={msg.id}
                href={getSafeExternalUrl(msg.url) || 'https://mail.google.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/65 px-3 py-2 transition-colors hover:bg-[var(--surface-hover)]/70"
              >
                <p className="truncate font-medium text-[var(--text-primary)]">{msg.subject}</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">{msg.from}</p>
                {msg.snippet && (
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                    {msg.snippet}
                  </p>
                )}
              </a>
            ))}
          </div>
        )}

        {/* 5. GOOGLE CHAT DRAFT CARD */}
        {card.type === 'chat_message' && card.payload.mode === 'draft' && (
          <div className="space-y-2.5">
            {Array.isArray(card.payload.spaces) &&
              (card.payload.spaces as Array<{ name: string; displayName: string }>).length > 0 && (
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Chat space
                  </span>
                  <select
                    value={chatSpaceId}
                    onChange={(e) => setChatSpaceId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
                  >
                    {(card.payload.spaces as Array<{ name: string; displayName: string }>).map(
                      (sp) => (
                        <option key={sp.name} value={sp.name}>
                          {sp.displayName}
                        </option>
                      )
                    )}
                  </select>
                </label>
              )}

            <label className="block">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Message</span>
              <textarea
                rows={3}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                aria-label="Google Chat message"
                className="mt-1 w-full resize-y rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() =>
                requestConfirmedWorkspaceAction({
                  title: 'Post Message to Google Chat?',
                  description:
                    'Confirming will post this message to your selected Google Chat space.',
                  details: [
                    { label: 'Space', value: String(card.payload.spaceName ?? 'Selected space') },
                    { label: 'Preview', value: chatText.slice(0, 110) || '(Empty message)' },
                  ],
                  confirmLabel: 'Send to Chat',
                  actionLabel: 'Posted Google Chat Message',
                  targetServices: ['chat'],
                  executor: (token) =>
                    sendChatMessage(token, { spaceId: chatSpaceId, messageText: chatText }),
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--google-blue-strong)] dark:text-[#041E49]"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Post to Chat</span>
            </button>
          </div>
        )}

        {/* 6. CONTACTS CARD */}
        {card.type === 'contact_card' && (
          <div className="space-y-2">
            {((card.payload.contacts as ContactPreviewItem[]) ?? []).length > 0 ? (
              ((card.payload.contacts as ContactPreviewItem[]) ?? []).map((person, idx) => (
                <div
                  key={`${person.name}_${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/65 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]">
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--text-primary)]">
                        {person.name}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {[person.email, person.phone, person.organization]
                          .filter(Boolean)
                          .join(' · ') || 'Contact saved'}
                      </p>
                    </div>
                  </div>
                  {person.email && (
                    <button
                      type="button"
                      onClick={() => void handleCopyText(`contact_${idx}`, person.email!)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--surface-hover)]"
                    >
                      {copiedId === `contact_${idx}` ? (
                        <Check className="h-3 w-3 text-[#34A853]" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{copiedId === `contact_${idx}` ? 'Copied' : 'Email'}</span>
                    </button>
                  )}
                </div>
              ))
            ) : (
              <p className="text-[var(--text-secondary)]">
                {Boolean(card.payload.requiresAuth)
                  ? 'Sign in with Google Workspace to look up contacts from your directory.'
                  : 'No matching contacts were found.'}
              </p>
            )}
          </div>
        )}

        {/* 7. WORKSPACE FILE CARD (DRIVE, DOCS, SHEETS, SLIDES, FORMS) */}
        {card.type === 'workspace_file' && card.payload.mode === 'draft' && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[var(--surface-pill)] px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                {String(card.payload.fileTypeLabel ?? 'Workspace File')}
              </span>
            </div>

            <label className="block">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Title</span>
              <input
                type="text"
                value={fileTitle}
                onChange={(e) => setFileTitle(e.target.value)}
                aria-label="Workspace file title"
                className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
              />
            </label>

            {Array.isArray(card.payload.highlights) &&
              (card.payload.highlights as string[]).length > 0 && (
                <ul className="space-y-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/55 px-3 py-2 text-[11.5px] text-[var(--text-secondary)]">
                  {(card.payload.highlights as string[]).slice(0, 6).map((item, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--google-blue)]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}

            {card.serviceId === 'sheets' &&
              Array.isArray(card.payload.sheetHeaders) &&
              (card.payload.sheetHeaders as string[]).length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[var(--surface-tonal)] text-[var(--text-secondary)]">
                      <tr>
                        {(card.payload.sheetHeaders as string[]).map((h, i) => (
                          <th key={i} className="px-2.5 py-1.5 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {((card.payload.sheetRows as string[][]) ?? [])
                        .slice(0, 4)
                        .map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className="border-t border-[var(--border-hairline)]"
                          >
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-2.5 py-1.5 text-[var(--text-primary)]">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}

            {card.serviceId === 'docs' && fileContentDraft && (
              <textarea
                rows={3}
                value={fileContentDraft}
                onChange={(e) => setFileContentDraft(e.target.value)}
                aria-label="Document draft body"
                className="w-full resize-y rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
              />
            )}

            <button
              type="button"
              onClick={() =>
                requestConfirmedWorkspaceAction({
                  title: `Create ${String(card.payload.fileTypeLabel ?? 'File')}?`,
                  description: `This will create a new file named "${fileTitle}" in your Google Workspace.`,
                  details: [
                    { label: 'Service', value: String(card.payload.fileTypeLabel ?? card.serviceId) },
                    { label: 'Title', value: fileTitle },
                  ],
                  confirmLabel: `Create ${String(card.payload.fileTypeLabel ?? 'File')}`,
                  actionLabel: `Created ${String(card.payload.fileTypeLabel ?? card.serviceId)}`,
                  targetServices: [card.serviceId, 'drive'],
                  executor: (token) =>
                    createWorkspaceFile(token, {
                      serviceId: card.serviceId,
                      title: fileTitle,
                      summary: String(card.payload.summary ?? ''),
                      highlights: (card.payload.highlights as string[]) ?? [],
                      contentDraft: fileContentDraft,
                      sheetHeaders: (card.payload.sheetHeaders as string[]) ?? [],
                      sheetRows: (card.payload.sheetRows as string[][]) ?? [],
                    }),
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--google-blue-strong)] dark:text-[#041E49]"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create in {card.deepLinkLabel.replace('Open in ', '')}</span>
            </button>
          </div>
        )}

        {card.type === 'workspace_file' && card.payload.mode === 'search_results' && (
          <div className="space-y-2">
            {(
              (card.payload.files as Array<{
                id: string;
                name: string;
                webViewLink?: string;
                modifiedTime?: string;
              }>) ?? []
            ).map((file) => (
              <a
                key={file.id || file.name}
                href={getSafeExternalUrl(file.webViewLink) || safeOpenUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/65 px-3 py-2 transition-colors hover:bg-[var(--surface-hover)]/70"
              >
                <span className="truncate font-medium text-[var(--text-primary)]">{file.name}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}

        {/* 8. GOOGLE KEEP NOTE / CHECKLIST CARD */}
        {card.type === 'keep_note' && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={keepTitle}
                onChange={(e) => setKeepTitle(e.target.value)}
                aria-label="Keep note title"
                className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setKeepPinned((p) => !p)}
                aria-label={keepPinned ? 'Unpin note' : 'Pin note'}
                className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                  keepPinned
                    ? 'border-[#F9AB00]/50 bg-[#FEF7E0] text-[#B06000] dark:bg-[#FBBC04]/20 dark:text-[#FDD663]'
                    : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:bg-[var(--surface-tonal)]'
                }`}
              >
                <Pin className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {keepBody !== '' && (
              <textarea
                rows={3}
                value={keepBody}
                onChange={(e) => setKeepBody(e.target.value)}
                aria-label="Keep note body"
                className="w-full resize-y rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
              />
            )}

            {keepItems.length > 0 && (
              <ul className="space-y-1.5">
                {keepItems.map((item) => (
                  <li key={item.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={() =>
                        setKeepItems((prev) =>
                          prev.map((it) =>
                            it.id === item.id ? { ...it, completed: !it.completed } : it
                          )
                        )
                      }
                      aria-label={`Toggle "${item.title}"`}
                      className="h-3.5 w-3.5 rounded accent-[var(--google-blue)]"
                    />
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) =>
                        setKeepItems((prev) =>
                          prev.map((it) =>
                            it.id === item.id ? { ...it, title: e.target.value } : it
                          )
                        )
                      }
                      className={`flex-1 bg-transparent text-xs focus:outline-none ${
                        item.completed
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    />
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const formatted = [
                    keepTitle,
                    keepBody,
                    ...keepItems.map((it) => `[${it.completed ? 'x' : ' '}] ${it.title}`),
                  ]
                    .filter(Boolean)
                    .join('\n');
                  void handleCopyText('keep_note', formatted);
                  onRecordActivity?.({
                    serviceId: 'keep',
                    actionLabel: 'Copied Keep Note',
                    status: 'completed',
                    detail: `Copied "${keepTitle}" to clipboard for Google Keep.`,
                    url: 'https://keep.google.com',
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                {copiedId === 'keep_note' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#34A853]" aria-hidden="true" />
                    <span>Copied Note</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Note</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* 9. GOOGLE TASKS INTERACTIVE CHECKLIST CARD */}
        {card.type === 'tasks_checklist' && card.payload.mode !== 'auth_required' && (
          <div className="space-y-2.5">
            <ul className="space-y-1.5">
              {tasksList.map((task) => (
                <li
                  key={task.id}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/55 px-2.5 py-1.5"
                >
                  <input
                    type="checkbox"
                    checked={task.completed}
                    aria-label={`Mark "${task.title}" as ${task.completed ? 'incomplete' : 'complete'}`}
                    onChange={() => {
                      const nextCompleted = !task.completed;
                      setTasksList((prev) =>
                        prev.map((t) =>
                          t.id === task.id ? { ...t, completed: nextCompleted } : t
                        )
                      );
                      if (task.googleTaskId && task.taskListId && accessToken) {
                        void toggleGoogleTaskCompletion(accessToken, {
                          taskListId: task.taskListId,
                          googleTaskId: task.googleTaskId,
                          completed: nextCompleted,
                        }).then((res) => {
                          if (res.ok) {
                            void refreshServiceSummary('tasks');
                            onRecordActivity?.({
                              serviceId: 'tasks',
                              actionLabel: nextCompleted ? 'Completed Task' : 'Reopened Task',
                              status: 'completed',
                              detail: task.title,
                              url: 'https://tasks.google.com',
                            });
                          }
                        });
                      } else {
                        onRecordActivity?.({
                          serviceId: 'tasks',
                          actionLabel: nextCompleted ? 'Checked Task Item' : 'Unchecked Task Item',
                          status: 'draft',
                          detail: task.title,
                        });
                      }
                    }}
                    className="h-3.5 w-3.5 shrink-0 rounded accent-[var(--google-blue)]"
                  />

                  <input
                    type="text"
                    value={task.title}
                    aria-label={`Edit task "${task.title}"`}
                    onChange={(e) =>
                      setTasksList((prev) =>
                        prev.map((t) =>
                          t.id === task.id ? { ...t, title: e.target.value } : t
                        )
                      )
                    }
                    className={`min-w-0 flex-1 bg-transparent text-xs focus:outline-none ${
                      task.completed
                        ? 'line-through text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  />

                  {task.due && (
                    <span className="shrink-0 rounded-full bg-[var(--surface-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                      {task.due}
                    </span>
                  )}
                </li>
              ))}
            </ul>

            {/* Inline quick-add task input */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newTaskDraft}
                onChange={(e) => setNewTaskDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newTaskDraft.trim()) {
                    e.preventDefault();
                    setTasksList((prev) => [
                      ...prev,
                      {
                        id: `task_user_${Date.now()}`,
                        title: newTaskDraft.trim(),
                        completed: false,
                      },
                    ]);
                    setNewTaskDraft('');
                  }
                }}
                placeholder="Add another task..."
                aria-label="Add another task"
                className="flex-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--google-blue)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newTaskDraft.trim()) return;
                  setTasksList((prev) => [
                    ...prev,
                    {
                      id: `task_user_${Date.now()}`,
                      title: newTaskDraft.trim(),
                      completed: false,
                    },
                  ]);
                  setNewTaskDraft('');
                }}
                aria-label="Add task item"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {card.payload.mode === 'draft_checklist' && (
              <button
                type="button"
                onClick={() =>
                  requestConfirmedWorkspaceAction({
                    title: 'Save Checklist to Google Tasks?',
                    description: `This will add ${tasksList.filter((t) => t.title.trim()).length} task item(s) to your default Google Tasks list.`,
                    details: [
                      { label: 'Checklist', value: card.title },
                      {
                        label: 'Items',
                        value: `${tasksList.filter((t) => t.title.trim()).length} tasks`,
                      },
                    ],
                    confirmLabel: 'Save to Google Tasks',
                    actionLabel: 'Saved Tasks Checklist',
                    targetServices: ['tasks'],
                    executor: (token) => createGoogleTasksChecklist(token, tasksList),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--google-blue-strong)] dark:text-[#041E49]"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save to Google Tasks</span>
              </button>
            )}
          </div>
        )}

        {/* SIGNED-OUT AUTH PROMPT FOR LIVE READ CARDS */}
        {card.payload.mode === 'auth_required' && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/70 p-3">
            <p className="text-xs text-[var(--text-secondary)]">
              Connect your Google Workspace account to inspect live data here.
            </p>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--google-blue-strong)] dark:text-[#041E49]"
            >
              <span>Sign in with Google</span>
            </button>
          </div>
        )}

        {/* Action Feedback Banner */}
        {feedback && (
          <div
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[11.5px] font-medium ${
              feedback.kind === 'success'
                ? 'bg-[#E6F4EA] text-[#137333] dark:bg-[#34A853]/18 dark:text-[#81C995]'
                : 'bg-[#FCE8E6] text-[#A50E0E] dark:bg-[#EA4335]/18 dark:text-[#F2B8B5]'
            }`}
          >
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Unified Card Footer with Direct Open in [Service] Deep-Link */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--surface-tonal)]/40 px-4 py-2">
        <span className="text-[11px] text-[var(--text-muted)]">
          {status === 'draft_ready'
            ? 'Editable · Confirms before saving'
            : status === 'done'
              ? 'Synced with Workspace'
              : 'Live Google service'}
        </span>
        <a
          href={safeOpenUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium text-[var(--google-blue)] transition-colors hover:bg-[var(--surface-active-pill)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
        >
          <span>{card.deepLinkLabel}</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
};
