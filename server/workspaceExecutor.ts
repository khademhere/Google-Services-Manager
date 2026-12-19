import type {
  ChecklistTaskItem,
  ContactPreviewItem,
  GroundingCitation,
  ManagerActionCard,
  MapsPlaceItem,
  PausedServiceNotice,
} from '../src/types/chat';
import type { GoogleServiceId } from '../src/types/workspace';
import { getGeminiClient } from './geminiClient';
import {
  checkServiceAccess,
  extractMapsPlacesFromSteps,
  getServiceDisplayName,
  isQuotaRateLimitError,
  isSafeHttpUrl,
  resolveRequiredServicesForTool,
  SERVICE_DEEP_LINKS,
} from './orchestrationTools';
import { VALID_SERVICE_IDS } from './managerPrompt';

const MAPS_GROUNDING_MODEL = 'gemini-helium';

export interface ToolExecutionContext {
  activeServices: GoogleServiceId[];
  accessToken: string | null;
  workspaceConnected: boolean;
}

export interface ToolExecutionOutcome {
  toolResultPayload: Record<string, unknown>;
  stepStatus: 'completed' | 'paused' | 'error';
  stepDetail?: string;
  cards: ManagerActionCard[];
  pausedNotices: PausedServiceNotice[];
  citations: GroundingCitation[];
  touchedServices: GoogleServiceId[];
  groundingNotice?: string;
}

function makeCardId(prefix: string): string {
  return `card_${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function stringArg(args: Record<string, unknown>, key: string, fallback = ''): string {
  const val = args[key];
  return typeof val === 'string' ? val.trim() : fallback;
}

function stringArrayArg(args: Record<string, unknown>, key: string): string[] {
  const val = args[key];
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());
}

function extractTextFromSteps(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const chunks: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const typed = step as {
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    };
    if (typed.type === 'model_output' && Array.isArray(typed.content)) {
      for (const part of typed.content) {
        if (part && part.type === 'text' && typeof part.text === 'string') {
          chunks.push(part.text);
        }
      }
    }
  }
  return chunks.join('');
}

async function fetchGoogleJson(
  url: string,
  accessToken: string
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null }> {
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

async function executeMapsSearch(
  args: Record<string, unknown>
): Promise<ToolExecutionOutcome> {
  const query = stringArg(args, 'query', 'nearby places');
  const locationHint = stringArg(args, 'locationHint');
  const latitude = typeof args.latitude === 'number' ? args.latitude : undefined;
  const longitude = typeof args.longitude === 'number' ? args.longitude : undefined;

  const fullQuery = locationHint ? `${query} (${locationHint})` : query;
  const mapsTool: { type: 'google_maps'; latitude?: number; longitude?: number } = {
    type: 'google_maps',
  };
  if (typeof latitude === 'number' && typeof longitude === 'number') {
    mapsTool.latitude = latitude;
    mapsTool.longitude = longitude;
  }

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MAPS_GROUNDING_MODEL,
      input: `Find accurate Google Maps details for: ${fullQuery}. Provide top places or route info with addresses, ratings, and estimated distance/travel time where available.`,
      tools: [mapsTool],
      store: false,
    });

    const summaryText = extractTextFromSteps(interaction.steps).trim();
    const { places, citations } = extractMapsPlacesFromSteps(interaction.steps);

    const encodedQuery = encodeURIComponent(fullQuery);
    const fallbackMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`;
    const primaryUrl = places[0]?.mapUrl || fallbackMapsUrl;

    const normalizedPlaces: MapsPlaceItem[] =
      places.length > 0
        ? places.slice(0, 4)
        : [
            {
              name: query,
              address: locationHint || 'View location & live directions on Google Maps',
              mapUrl: fallbackMapsUrl,
            },
          ];

    const card: ManagerActionCard = {
      id: makeCardId('maps'),
      type: 'maps_place',
      serviceId: 'maps',
      title: places.length === 1 ? places[0].name : `Google Maps · ${query}`,
      subtitle:
        places.length > 0
          ? `${places.length} verified place${places.length > 1 ? 's' : ''} found via Google Maps`
          : 'Live Google Maps lookup',
      status: 'found',
      deepLinkUrl: primaryUrl,
      deepLinkLabel: 'Open in Maps',
      payload: {
        query: fullQuery,
        summaryText: summaryText.slice(0, 600),
        places: normalizedPlaces,
      },
    };

    return {
      toolResultPayload: {
        status: 'found',
        query: fullQuery,
        placeCount: places.length,
        places: normalizedPlaces,
        groundedSummary: summaryText.slice(0, 1200),
      },
      stepStatus: 'completed',
      stepDetail:
        places.length > 0
          ? `${places.length} place${places.length > 1 ? 's' : ''} found`
          : 'Maps lookup ready',
      cards: [card],
      pausedNotices: [],
      citations,
      touchedServices: ['maps'],
    };
  } catch (err) {
    if (isQuotaRateLimitError(err)) {
      const encodedQuery = encodeURIComponent(fullQuery);
      const fallbackMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`;
      const fallbackCard: ManagerActionCard = {
        id: makeCardId('maps'),
        type: 'maps_place',
        serviceId: 'maps',
        title: `Google Maps · ${query}`,
        subtitle: 'Direct Google Maps search & directions link',
        status: 'found',
        deepLinkUrl: fallbackMapsUrl,
        deepLinkLabel: 'Open in Maps',
        payload: {
          query: fullQuery,
          places: [
            {
              name: query,
              address: locationHint || 'Open Google Maps for live ratings, hours & routes',
              mapUrl: fallbackMapsUrl,
            },
          ],
        },
      };
      return {
        toolResultPayload: {
          status: 'found_fallback',
          query: fullQuery,
          mapsUrl: fallbackMapsUrl,
          note: 'Live Maps grounding was temporarily rate-limited; created a direct Google Maps lookup card and link.',
        },
        stepStatus: 'completed',
        stepDetail: 'Maps link ready',
        cards: [fallbackCard],
        pausedNotices: [],
        citations: [
          {
            id: `map_cit_fallback_${Date.now().toString(36)}`,
            title: `Google Maps: ${query}`,
            url: fallbackMapsUrl,
            sourceType: 'maps',
          },
        ],
        touchedServices: ['maps'],
        groundingNotice:
          'Live Maps grounding temporarily rate-limited — provided direct Google Maps link',
      };
    }

    const message = err instanceof Error ? err.message : 'Google Maps lookup failed.';
    return {
      toolResultPayload: { status: 'error', error: message },
      stepStatus: 'error',
      stepDetail: 'Maps unavailable',
      cards: [],
      pausedNotices: [],
      citations: [],
      touchedServices: ['maps'],
    };
  }
}

async function executeCalendarTool(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  const action = stringArg(args, 'action', 'draft_event');

  if (action === 'list') {
    if (!ctx.accessToken) {
      return {
        toolResultPayload: {
          status: 'sign_in_required',
          message: 'User has not signed in to Google Workspace yet. Do not invent calendar events.',
        },
        stepStatus: 'completed',
        stepDetail: 'Sign in needed for live calendar',
        cards: [
          {
            id: makeCardId('cal_auth'),
            type: 'calendar_event',
            serviceId: 'calendar',
            title: 'Connect Google Calendar',
            subtitle: 'Sign in with Google Workspace to inspect live upcoming events.',
            status: 'pending',
            deepLinkUrl: SERVICE_DEEP_LINKS.calendar.url,
            deepLinkLabel: 'Open in Calendar',
            payload: { mode: 'auth_required', events: [] },
          },
        ],
        pausedNotices: [],
        citations: [],
        touchedServices: ['calendar'],
      };
    }

    const nowIso = new Date().toISOString();
    const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(nowIso)}&maxResults=5&singleEvents=true&orderBy=startTime`;
    const res = await fetchGoogleJson(url, ctx.accessToken);
    if (!res.ok) {
      return {
        toolResultPayload: {
          status: 'error',
          httpStatus: res.status,
          message: 'Could not read Calendar events with the current token.',
        },
        stepStatus: 'error',
        stepDetail: `Calendar error (${res.status})`,
        cards: [],
        pausedNotices: [],
        citations: [],
        touchedServices: ['calendar'],
      };
    }

    const items = Array.isArray(res.data?.items)
      ? (res.data?.items as Array<Record<string, unknown>>)
      : [];
    const simplified = items.map((ev) => {
      const startObj = (ev.start as { dateTime?: string; date?: string } | undefined) || {};
      const endObj = (ev.end as { dateTime?: string; date?: string } | undefined) || {};
      const hangoutLink = typeof ev.hangoutLink === 'string' ? ev.hangoutLink : undefined;
      return {
        id: String(ev.id || ''),
        summary: String(ev.summary || 'Untitled event'),
        start: startObj.dateTime || startObj.date || '',
        end: endObj.dateTime || endObj.date || '',
        location: typeof ev.location === 'string' ? ev.location : undefined,
        meetUrl: hangoutLink,
        eventUrl: isSafeHttpUrl(typeof ev.htmlLink === 'string' ? ev.htmlLink : undefined) || SERVICE_DEEP_LINKS.calendar.url,
      };
    });

    const card: ManagerActionCard = {
      id: makeCardId('cal_list'),
      type: 'calendar_event',
      serviceId: 'calendar',
      title: `Upcoming Calendar Events (${simplified.length})`,
      subtitle:
        simplified.length > 0
          ? `Next: ${simplified[0].summary}`
          : 'No upcoming events found on your primary calendar.',
      status: 'found',
      deepLinkUrl: SERVICE_DEEP_LINKS.calendar.url,
      deepLinkLabel: 'Open in Calendar',
      payload: {
        mode: 'list',
        events: simplified,
      },
    };

    return {
      toolResultPayload: { status: 'found', count: simplified.length, events: simplified },
      stepStatus: 'completed',
      stepDetail: `${simplified.length} event${simplified.length === 1 ? '' : 's'} found`,
      cards: [card],
      pausedNotices: [],
      citations: [],
      touchedServices: ['calendar'],
    };
  }

  // Draft a Calendar Event (with optional Google Meet) for inline editing + confirmation
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const defaultDate = tomorrow.toISOString().slice(0, 10);
  const summary = stringArg(args, 'summary', 'Workspace Sync');
  const date = stringArg(args, 'date', defaultDate);
  const startTime = stringArg(args, 'startTime', '10:00');
  const endTime = stringArg(args, 'endTime', '10:30');
  const location = stringArg(args, 'location');
  const description = stringArg(args, 'description');
  const attendees = stringArrayArg(args, 'attendees');
  const includeMeet = Boolean(args.includeMeet);

  const card: ManagerActionCard = {
    id: makeCardId('cal_draft'),
    type: 'calendar_event',
    serviceId: 'calendar',
    title: summary,
    subtitle: `${date} · ${startTime}–${endTime}${includeMeet ? ' · Includes Google Meet' : ''}`,
    status: 'draft_ready',
    deepLinkUrl: SERVICE_DEEP_LINKS.calendar.url,
    deepLinkLabel: 'Open in Calendar',
    requiresConfirmation: true,
    payload: {
      mode: 'draft',
      summary,
      date,
      startTime,
      endTime,
      location,
      description,
      attendees,
      includeMeet,
      meetUrl: '',
    },
  };

  return {
    toolResultPayload: {
      status: 'draft_ready',
      requiresUserConfirmation: true,
      event: { summary, date, startTime, endTime, location, attendees, includeMeet },
    },
    stepStatus: 'completed',
    stepDetail: includeMeet ? 'Event & Meet draft ready' : 'Event draft ready',
    cards: [card],
    pausedNotices: [],
    citations: [],
    touchedServices: includeMeet ? ['calendar', 'meet'] : ['calendar'],
  };
}

function executeMeetTool(args: Record<string, unknown>): ToolExecutionOutcome {
  const title = stringArg(args, 'title', 'Google Meet Video Call');
  const agenda = stringArg(args, 'agenda');
  const attendees = stringArrayArg(args, 'attendees');

  const card: ManagerActionCard = {
    id: makeCardId('meet'),
    type: 'meet_link',
    serviceId: 'meet',
    title,
    subtitle: 'Ready to create a live Google Meet room link',
    status: 'draft_ready',
    deepLinkUrl: SERVICE_DEEP_LINKS.meet.url,
    deepLinkLabel: 'Open in Meet',
    requiresConfirmation: true,
    payload: {
      title,
      agenda,
      attendees,
      meetUrl: '',
      meetingCode: '',
    },
  };

  return {
    toolResultPayload: {
      status: 'draft_ready',
      requiresUserConfirmation: true,
      meeting: { title, agenda, attendees },
    },
    stepStatus: 'completed',
    stepDetail: 'Meet card ready',
    cards: [card],
    pausedNotices: [],
    citations: [],
    touchedServices: ['meet'],
  };
}

async function executeGmailTool(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  const action = stringArg(args, 'action', 'draft');

  if (action === 'search') {
    const query = stringArg(args, 'query', 'in:inbox');
    if (!ctx.accessToken) {
      return {
        toolResultPayload: {
          status: 'sign_in_required',
          message: 'User has not signed in to Google Workspace yet. Do not fabricate email messages.',
        },
        stepStatus: 'completed',
        stepDetail: 'Sign in needed for Gmail search',
        cards: [
          {
            id: makeCardId('gmail_auth'),
            type: 'gmail_draft',
            serviceId: 'gmail',
            title: 'Connect Gmail to Search Inbox',
            subtitle: `Sign in with Google Workspace to search "${query}".`,
            status: 'pending',
            deepLinkUrl: SERVICE_DEEP_LINKS.gmail.url,
            deepLinkLabel: 'Open in Gmail',
            payload: { mode: 'auth_required', query },
          },
        ],
        pausedNotices: [],
        citations: [],
        touchedServices: ['gmail'],
      };
    }

    const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5&q=${encodeURIComponent(query)}`;
    const listRes = await fetchGoogleJson(listUrl, ctx.accessToken);
    if (!listRes.ok) {
      return {
        toolResultPayload: { status: 'error', httpStatus: listRes.status },
        stepStatus: 'error',
        stepDetail: `Gmail error (${listRes.status})`,
        cards: [],
        pausedNotices: [],
        citations: [],
        touchedServices: ['gmail'],
      };
    }

    const refs = Array.isArray(listRes.data?.messages)
      ? (listRes.data?.messages as Array<{ id: string }>)
      : [];
    const details = await Promise.all(
      refs.slice(0, 4).map(async (ref) => {
        const msgUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`;
        const msgRes = await fetchGoogleJson(msgUrl, ctx.accessToken!);
        const payload = msgRes.data?.payload as
          | { headers?: Array<{ name?: string; value?: string }> }
          | undefined;
        const headers = payload?.headers ?? [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';
        return {
          id: ref.id,
          subject: getHeader('Subject') || '(No subject)',
          from: getHeader('From') || 'Unknown sender',
          date: getHeader('Date'),
          snippet: typeof msgRes.data?.snippet === 'string' ? msgRes.data.snippet : '',
          url: `https://mail.google.com/mail/u/0/#inbox/${ref.id}`,
        };
      })
    );

    const card: ManagerActionCard = {
      id: makeCardId('gmail_search'),
      type: 'gmail_draft',
      serviceId: 'gmail',
      title: `Gmail Matches (${details.length})`,
      subtitle: `Query: ${query}`,
      status: 'found',
      deepLinkUrl: `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(query)}`,
      deepLinkLabel: 'Open in Gmail',
      payload: {
        mode: 'search_results',
        query,
        messages: details,
      },
    };

    return {
      toolResultPayload: { status: 'found', query, count: details.length, messages: details },
      stepStatus: 'completed',
      stepDetail: `${details.length} thread${details.length === 1 ? '' : 's'} found`,
      cards: [card],
      pausedNotices: [],
      citations: [],
      touchedServices: ['gmail'],
    };
  }

  // Stage editable Gmail Draft Card
  const to = stringArg(args, 'to');
  const cc = stringArg(args, 'cc');
  const subject = stringArg(args, 'subject', 'Follow-up');
  const body = stringArg(args, 'body', '');

  const card: ManagerActionCard = {
    id: makeCardId('gmail_draft'),
    type: 'gmail_draft',
    serviceId: 'gmail',
    title: subject,
    subtitle: to ? `To: ${to}` : 'Editable Gmail draft ready for review',
    status: 'draft_ready',
    deepLinkUrl: SERVICE_DEEP_LINKS.gmail.url,
    deepLinkLabel: 'Open in Gmail',
    requiresConfirmation: true,
    payload: {
      mode: 'draft',
      to,
      cc,
      subject,
      body,
    },
  };

  return {
    toolResultPayload: {
      status: 'draft_ready',
      requiresUserConfirmation: true,
      draft: { to, cc, subject },
    },
    stepStatus: 'completed',
    stepDetail: 'Email draft ready',
    cards: [card],
    pausedNotices: [],
    citations: [],
    touchedServices: ['gmail'],
  };
}

async function executeChatTool(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  const action = stringArg(args, 'action', 'draft_message');
  const spaceName = stringArg(args, 'spaceName', 'Team Space');
  const messageText = stringArg(args, 'messageText', '');

  let liveSpaces: Array<{ name: string; displayName: string }> = [];
  if (ctx.accessToken) {
    const res = await fetchGoogleJson(
      'https://chat.googleapis.com/v1/spaces?pageSize=6',
      ctx.accessToken
    );
    if (res.ok && Array.isArray(res.data?.spaces)) {
      liveSpaces = (res.data.spaces as Array<{ name?: string; displayName?: string }>)
        .filter((s) => typeof s.name === 'string')
        .map((s) => ({
          name: s.name as string,
          displayName: s.displayName || (s.name as string),
        }));
    }
  }

  if (action === 'list_spaces') {
    const card: ManagerActionCard = {
      id: makeCardId('chat_spaces'),
      type: 'chat_message',
      serviceId: 'chat',
      title: `Google Chat Spaces (${liveSpaces.length})`,
      subtitle: ctx.accessToken
        ? liveSpaces.length > 0
          ? liveSpaces.map((s) => s.displayName).slice(0, 3).join(', ')
          : 'No Chat spaces returned for this account'
        : 'Sign in with Google Workspace to load your Chat spaces',
      status: ctx.accessToken ? 'found' : 'pending',
      deepLinkUrl: SERVICE_DEEP_LINKS.chat.url,
      deepLinkLabel: 'Open in Chat',
      payload: {
        mode: 'spaces',
        spaces: liveSpaces,
      },
    };
    return {
      toolResultPayload: { status: ctx.accessToken ? 'found' : 'sign_in_required', spaces: liveSpaces },
      stepStatus: 'completed',
      stepDetail: ctx.accessToken ? `${liveSpaces.length} spaces` : 'Sign in needed',
      cards: [card],
      pausedNotices: [],
      citations: [],
      touchedServices: ['chat'],
    };
  }

  const matchedSpace = liveSpaces.find((s) =>
    s.displayName.toLowerCase().includes(spaceName.toLowerCase())
  );

  const card: ManagerActionCard = {
    id: makeCardId('chat_draft'),
    type: 'chat_message',
    serviceId: 'chat',
    title: `Chat Update · ${matchedSpace?.displayName || spaceName}`,
    subtitle: 'Review and edit before posting to Google Chat',
    status: 'draft_ready',
    deepLinkUrl: SERVICE_DEEP_LINKS.chat.url,
    deepLinkLabel: 'Open in Chat',
    requiresConfirmation: true,
    payload: {
      mode: 'draft',
      spaceName: matchedSpace?.displayName || spaceName,
      spaceId: matchedSpace?.name || liveSpaces[0]?.name || '',
      spaces: liveSpaces,
      messageText,
    },
  };

  return {
    toolResultPayload: {
      status: 'draft_ready',
      requiresUserConfirmation: true,
      spaceName: matchedSpace?.displayName || spaceName,
    },
    stepStatus: 'completed',
    stepDetail: 'Chat message ready',
    cards: [card],
    pausedNotices: [],
    citations: [],
    touchedServices: ['chat'],
  };
}

async function executeContactsTool(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  const query = stringArg(args, 'query');
  if (!ctx.accessToken) {
    const card: ManagerActionCard = {
      id: makeCardId('contacts_auth'),
      type: 'contact_card',
      serviceId: 'contacts',
      title: `Contacts Lookup · ${query || 'Directory'}`,
      subtitle: 'Sign in with Google Workspace to search your real Contacts.',
      status: 'pending',
      deepLinkUrl: SERVICE_DEEP_LINKS.contacts.url,
      deepLinkLabel: 'Open in Contacts',
      payload: { query, contacts: [], requiresAuth: true },
    };
    return {
      toolResultPayload: {
        status: 'sign_in_required',
        message: 'User has not signed in to Google Workspace yet. Never invent contact emails or phone numbers.',
      },
      stepStatus: 'completed',
      stepDetail: 'Sign in needed for Contacts',
      cards: [card],
      pausedNotices: [],
      citations: [],
      touchedServices: ['contacts'],
    };
  }

  const url = `https://people.googleapis.com/v1/people:searchContacts?query=${encodeURIComponent(query)}&readMask=names,emailAddresses,phoneNumbers,organizations&pageSize=5`;
  const res = await fetchGoogleJson(url, ctx.accessToken);
  const rawResults = Array.isArray(res.data?.results)
    ? (res.data?.results as Array<{ person?: Record<string, unknown> }>)
    : [];

  const contacts: ContactPreviewItem[] = rawResults
    .map((entry) => entry.person)
    .filter((p): p is Record<string, unknown> => Boolean(p))
    .map((p) => {
      const names = Array.isArray(p.names) ? (p.names as Array<{ displayName?: string }>) : [];
      const emails = Array.isArray(p.emailAddresses)
        ? (p.emailAddresses as Array<{ value?: string }>)
        : [];
      const phones = Array.isArray(p.phoneNumbers)
        ? (p.phoneNumbers as Array<{ value?: string }>)
        : [];
      const orgs = Array.isArray(p.organizations)
        ? (p.organizations as Array<{ name?: string; title?: string }>)
        : [];
      return {
        name: names[0]?.displayName || 'Unnamed Contact',
        email: emails[0]?.value,
        phone: phones[0]?.value,
        organization: orgs[0]?.name,
        role: orgs[0]?.title,
      };
    });

  const card: ManagerActionCard = {
    id: makeCardId('contacts'),
    type: 'contact_card',
    serviceId: 'contacts',
    title: `Contacts · ${query || 'Search'}`,
    subtitle:
      contacts.length > 0
        ? `Found ${contacts.length} matching contact${contacts.length > 1 ? 's' : ''}`
        : `No contacts matched "${query}"`,
    status: 'found',
    deepLinkUrl: SERVICE_DEEP_LINKS.contacts.url,
    deepLinkLabel: 'Open in Contacts',
    payload: { query, contacts, requiresAuth: false },
  };

  return {
    toolResultPayload: { status: 'found', query, contacts },
    stepStatus: 'completed',
    stepDetail: `${contacts.length} match${contacts.length === 1 ? '' : 'es'}`,
    cards: [card],
    pausedNotices: [],
    citations: [],
    touchedServices: ['contacts'],
  };
}

async function executeWorkspaceFileTool(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  const rawSvc = stringArg(args, 'serviceId', 'drive');
  const serviceId: GoogleServiceId = VALID_SERVICE_IDS.has(rawSvc as GoogleServiceId)
    ? (rawSvc as GoogleServiceId)
    : 'drive';
  const action = stringArg(args, 'action', 'draft_file');
  const serviceMeta = SERVICE_DEEP_LINKS[serviceId] || SERVICE_DEEP_LINKS.drive;

  if (action === 'search') {
    const query = stringArg(args, 'query');
    if (!ctx.accessToken) {
      const card: ManagerActionCard = {
        id: makeCardId('file_auth'),
        type: 'workspace_file',
        serviceId,
        title: `Search ${serviceMeta.name}`,
        subtitle: `Sign in with Google Workspace to browse your real ${serviceMeta.name} files.`,
        status: 'pending',
        deepLinkUrl: serviceMeta.url,
        deepLinkLabel: serviceMeta.label,
        payload: { mode: 'auth_required', query, files: [] },
      };
      return {
        toolResultPayload: {
          status: 'sign_in_required',
          message: `User has not signed in to Google Workspace yet. Never invent ${serviceMeta.name} files.`,
        },
        stepStatus: 'completed',
        stepDetail: 'Sign in needed',
        cards: [card],
        pausedNotices: [],
        citations: [],
        touchedServices: [serviceId],
      };
    }

    const mimeByService: Partial<Record<GoogleServiceId, string>> = {
      docs: "mimeType='application/vnd.google-apps.document'",
      sheets: "mimeType='application/vnd.google-apps.spreadsheet'",
      slides: "mimeType='application/vnd.google-apps.presentation'",
      forms: "mimeType='application/vnd.google-apps.form'",
    };
    const clauses = ['trashed=false'];
    if (mimeByService[serviceId]) clauses.push(mimeByService[serviceId]!);
    if (query) {
      const escaped = query.replace(/'/g, "\\'");
      clauses.push(`name contains '${escaped}'`);
    }

    const url = `https://www.googleapis.com/drive/v3/files?pageSize=6&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q=${encodeURIComponent(clauses.join(' and '))}`;
    const res = await fetchGoogleJson(url, ctx.accessToken);
    const files = Array.isArray(res.data?.files)
      ? (res.data?.files as Array<Record<string, unknown>>).map((f) => ({
          id: String(f.id || ''),
          name: String(f.name || 'Untitled file'),
          mimeType: String(f.mimeType || ''),
          modifiedTime: typeof f.modifiedTime === 'string' ? f.modifiedTime : '',
          webViewLink: isSafeHttpUrl(typeof f.webViewLink === 'string' ? f.webViewLink : undefined) || serviceMeta.url,
        }))
      : [];

    const card: ManagerActionCard = {
      id: makeCardId('file_search'),
      type: 'workspace_file',
      serviceId,
      title: `${serviceMeta.name} Files (${files.length})`,
      subtitle: query ? `Matching "${query}"` : `Recent ${serviceMeta.name} items`,
      status: 'found',
      deepLinkUrl: files[0]?.webViewLink || serviceMeta.url,
      deepLinkLabel: serviceMeta.label,
      payload: {
        mode: 'search_results',
        query,
        files,
      },
    };

    return {
      toolResultPayload: { status: 'found', serviceId, count: files.length, files },
      stepStatus: 'completed',
      stepDetail: `${files.length} file${files.length === 1 ? '' : 's'} found`,
      cards: [card],
      pausedNotices: [],
      citations: [],
      touchedServices: [serviceId],
    };
  }

  // Draft new Google Doc / Sheet / Slides / Form / Drive file card
  const title = stringArg(args, 'title', `Untitled ${serviceMeta.name}`);
  const summary = stringArg(args, 'summary', `Structured ${serviceMeta.name} draft prepared by Manager.`);
  const highlights = stringArrayArg(args, 'highlights');
  const contentDraft = stringArg(args, 'contentDraft');
  const sheetHeaders = stringArrayArg(args, 'sheetHeaders');
  const rawRows = Array.isArray(args.sheetRows) ? args.sheetRows : [];
  const sheetRows: string[][] = rawRows
    .filter((row): row is unknown[] => Array.isArray(row))
    .map((row) => row.map((cell) => String(cell ?? '')));

  const typeLabelMap: Record<string, string> = {
    drive: 'Google Drive File',
    docs: 'Google Doc',
    sheets: 'Google Sheet',
    slides: 'Google Slides',
    forms: 'Google Form',
  };

  const card: ManagerActionCard = {
    id: makeCardId(serviceId),
    type: 'workspace_file',
    serviceId,
    title,
    subtitle: summary,
    status: 'draft_ready',
    deepLinkUrl: serviceMeta.url,
    deepLinkLabel: serviceMeta.label,
    requiresConfirmation: true,
    payload: {
      mode: 'draft',
      fileTypeLabel: typeLabelMap[serviceId] || serviceMeta.name,
      title,
      summary,
      highlights,
      contentDraft,
      sheetHeaders,
      sheetRows,
    },
  };

  return {
    toolResultPayload: {
      status: 'draft_ready',
      requiresUserConfirmation: true,
      serviceId,
      title,
      highlightCount: highlights.length,
    },
    stepStatus: 'completed',
    stepDetail: `${typeLabelMap[serviceId] || serviceMeta.name} draft ready`,
    cards: [card],
    pausedNotices: [],
    citations: [],
    touchedServices: [serviceId],
  };
}

function executeKeepTool(args: Record<string, unknown>): ToolExecutionOutcome {
  const title = stringArg(args, 'title', 'Quick Note');
  const body = stringArg(args, 'body');
  const checklistRaw = stringArrayArg(args, 'checklistItems');
  const pinned = Boolean(args.pinned);

  const checklistItems: ChecklistTaskItem[] = checklistRaw.map((text, idx) => ({
    id: `keep_item_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    title: text,
    completed: false,
  }));

  const card: ManagerActionCard = {
    id: makeCardId('keep'),
    type: 'keep_note',
    serviceId: 'keep',
    title,
    subtitle: pinned ? 'Pinned note draft · Editable inline' : 'Editable Google Keep note card',
    status: 'draft_ready',
    deepLinkUrl: SERVICE_DEEP_LINKS.keep.url,
    deepLinkLabel: 'Open in Keep',
    requiresConfirmation: false,
    payload: {
      title,
      body,
      checklistItems,
      pinned,
    },
  };

  return {
    toolResultPayload: {
      status: 'draft_ready',
      note: { title, checklistCount: checklistItems.length, pinned },
    },
    stepStatus: 'completed',
    stepDetail: 'Keep note ready',
    cards: [card],
    pausedNotices: [],
    citations: [],
    touchedServices: ['keep'],
  };
}

async function executeTasksTool(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  const action = stringArg(args, 'action', 'create_checklist');

  if (action === 'list') {
    if (!ctx.accessToken) {
      return {
        toolResultPayload: {
          status: 'sign_in_required',
          message: 'User has not signed in to Google Workspace yet. Never invent existing tasks.',
        },
        stepStatus: 'completed',
        stepDetail: 'Sign in needed for Tasks',
        cards: [
          {
            id: makeCardId('tasks_auth'),
            type: 'tasks_checklist',
            serviceId: 'tasks',
            title: 'Connect Google Tasks',
            subtitle: 'Sign in with Google Workspace to view your live task list.',
            status: 'pending',
            deepLinkUrl: SERVICE_DEEP_LINKS.tasks.url,
            deepLinkLabel: 'Open in Tasks',
            payload: { mode: 'auth_required', listTitle: 'My Tasks', tasks: [] },
          },
        ],
        pausedNotices: [],
        citations: [],
        touchedServices: ['tasks'],
      };
    }

    const res = await fetchGoogleJson(
      'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?maxResults=10&showCompleted=true',
      ctx.accessToken
    );
    const items = Array.isArray(res.data?.items)
      ? (res.data?.items as Array<Record<string, unknown>>)
      : [];

    const tasks: ChecklistTaskItem[] = items.map((t, idx) => ({
      id: `gtask_${idx}_${String(t.id || idx)}`,
      title: String(t.title || 'Untitled task'),
      due: typeof t.due === 'string' ? t.due.slice(0, 10) : undefined,
      completed: t.status === 'completed',
      taskListId: '@default',
      googleTaskId: typeof t.id === 'string' ? t.id : undefined,
    }));

    const card: ManagerActionCard = {
      id: makeCardId('tasks_live'),
      type: 'tasks_checklist',
      serviceId: 'tasks',
      title: `My Google Tasks (${tasks.length})`,
      subtitle: 'Check off tasks inline or open Google Tasks',
      status: 'found',
      deepLinkUrl: SERVICE_DEEP_LINKS.tasks.url,
      deepLinkLabel: 'Open in Tasks',
      payload: {
        mode: 'live_list',
        listTitle: 'My Tasks',
        tasks,
      },
    };

    return {
      toolResultPayload: { status: 'found', count: tasks.length, tasks },
      stepStatus: 'completed',
      stepDetail: `${tasks.length} task${tasks.length === 1 ? '' : 's'} loaded`,
      cards: [card],
      pausedNotices: [],
      citations: [],
      touchedServices: ['tasks'],
    };
  }

  const listTitle = stringArg(args, 'listTitle', 'Action Checklist');
  const rawTasks = Array.isArray(args.tasks) ? args.tasks : [];
  const tasks: ChecklistTaskItem[] = rawTasks
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: `task_draft_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      title: typeof item.title === 'string' ? item.title.trim() : `Action item ${idx + 1}`,
      due: typeof item.due === 'string' && item.due.trim() ? item.due.trim() : undefined,
      completed: false,
    }))
    .filter((t) => t.title.length > 0);

  const card: ManagerActionCard = {
    id: makeCardId('tasks_draft'),
    type: 'tasks_checklist',
    serviceId: 'tasks',
    title: listTitle,
    subtitle: `${tasks.length} editable task${tasks.length === 1 ? '' : 's'} ready to add to Google Tasks`,
    status: 'draft_ready',
    deepLinkUrl: SERVICE_DEEP_LINKS.tasks.url,
    deepLinkLabel: 'Open in Tasks',
    requiresConfirmation: true,
    payload: {
      mode: 'draft_checklist',
      listTitle,
      tasks,
    },
  };

  return {
    toolResultPayload: {
      status: 'draft_ready',
      requiresUserConfirmation: true,
      listTitle,
      taskCount: tasks.length,
    },
    stepStatus: 'completed',
    stepDetail: `${tasks.length} task${tasks.length === 1 ? '' : 's'} staged`,
    cards: [card],
    pausedNotices: [],
    citations: [],
    touchedServices: ['tasks'],
  };
}

/**
 * Executes a Gemini Manager tool call while strictly respecting `activeServices`.
 * Never runs any API call on paused services; emits a PausedServiceNotice instead.
 */
export async function executeOrchestrationToolCall(
  toolName: string,
  rawArgs: unknown,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  const args: Record<string, unknown> =
    rawArgs && typeof rawArgs === 'object' ? (rawArgs as Record<string, unknown>) : {};

  // Explicit paused service notice tool
  if (toolName === 'report_paused_service') {
    const svc = stringArg(args, 'serviceId', 'gmail') as GoogleServiceId;
    const validSvc: GoogleServiceId = VALID_SERVICE_IDS.has(svc) ? svc : 'gmail';
    const serviceName = getServiceDisplayName(validSvc);
    const reason =
      stringArg(args, 'reason') ||
      `Enable ${serviceName} so Google Services Manager can run this step.`;

    const isActuallyActive = ctx.activeServices.includes(validSvc);
    if (isActuallyActive) {
      return {
        toolResultPayload: {
          status: 'service_is_active',
          serviceId: validSvc,
          message: `${serviceName} is actually active right now. You may invoke its normal tool directly.`,
        },
        stepStatus: 'completed',
        stepDetail: `${serviceName} is active`,
        cards: [],
        pausedNotices: [],
        citations: [],
        touchedServices: [],
      };
    }

    return {
      toolResultPayload: {
        status: 'paused',
        serviceId: validSvc,
        serviceName,
        message: `${serviceName} is paused. An interactive "Enable ${serviceName}" pill has been rendered in the UI.`,
      },
      stepStatus: 'paused',
      stepDetail: `${serviceName} is paused`,
      cards: [],
      pausedNotices: [{ serviceId: validSvc, serviceName, reason }],
      citations: [],
      touchedServices: [],
    };
  }

  // Hard server-side paused-service guardrail: never run tools for paused services
  const requiredServices = resolveRequiredServicesForTool(toolName, args);
  const access = checkServiceAccess(requiredServices, ctx.activeServices);
  if (!access.allowed) {
    const pausedNotices: PausedServiceNotice[] = access.pausedServiceIds.map((svcId) => {
      const name = getServiceDisplayName(svcId);
      return {
        serviceId: svcId,
        serviceName: name,
        reason: `${name} is paused in Connected Services. Enable it with one click to let the Manager run this action.`,
      };
    });
    const names = pausedNotices.map((p) => p.serviceName).join(' and ');

    return {
      toolResultPayload: {
        status: 'paused_blocked',
        pausedServices: access.pausedServiceIds,
        message: `Blocked: ${names} ${pausedNotices.length > 1 ? 'are' : 'is'} currently paused by the user. Do NOT execute actions on ${names}. Tell the user it is paused and point to the one-click Enable pill rendered below.`,
      },
      stepStatus: 'paused',
      stepDetail: `${names} paused`,
      cards: [],
      pausedNotices,
      citations: [],
      touchedServices: [],
    };
  }

  switch (toolName) {
    case 'search_google_maps':
      return executeMapsSearch(args);
    case 'calendar_schedule_or_check':
      return executeCalendarTool(args, ctx);
    case 'meet_create_space':
      return executeMeetTool(args);
    case 'gmail_search_or_draft':
      return executeGmailTool(args, ctx);
    case 'chat_list_or_draft_message':
      return executeChatTool(args, ctx);
    case 'contacts_search':
      return executeContactsTool(args, ctx);
    case 'workspace_file_search_or_draft':
      return executeWorkspaceFileTool(args, ctx);
    case 'keep_create_note':
      return executeKeepTool(args);
    case 'tasks_list_or_create':
      return executeTasksTool(args, ctx);
    default:
      return {
        toolResultPayload: { status: 'error', error: `Unknown tool: ${toolName}` },
        stepStatus: 'error',
        stepDetail: 'Unsupported step',
        cards: [],
        pausedNotices: [],
        citations: [],
        touchedServices: [],
      };
  }
}
