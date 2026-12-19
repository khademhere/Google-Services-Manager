import { GoogleServiceId, ServiceLiveSummary, ServicePeekItem } from '../types/workspace';
import { RATE_LIMIT_MESSAGE } from '../utils/summaryCache';
import { formatRelativeDate } from '../utils/workspaceLogic';
import { FIREBASE_PROJECT_ID } from './googleAuth';

export interface FetchSummaryResult {
  summary: ServiceLiveSummary;
  unauthorized?: boolean;
  rateLimited?: boolean;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function makeRateLimitedResult(): FetchSummaryResult {
  return {
    rateLimited: true,
    summary: {
      status: 'rate_limited',
      summaryLine: RATE_LIMIT_MESSAGE,
      errorMessage:
        'Google API rate limit reached briefly. Automatic retries are paused — click to retry.',
      items: [],
    },
  };
}

async function fetchJson(
  url: string,
  accessToken: string
): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}

function makeDriveFilesQuery(mimeType?: string): string {
  const q = mimeType
    ? `mimeType='${mimeType}' and trashed=false`
    : 'trashed=false';
  const params = new URLSearchParams({
    pageSize: '6',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
    q,
  });
  return `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
}

async function fetchDriveCollection(
  accessToken: string,
  mimeType: string | undefined,
  singularLabel: string,
  pluralLabel: string
): Promise<FetchSummaryResult> {
  const { ok, status, data } = await fetchJson(makeDriveFilesQuery(mimeType), accessToken);
  if (status === 401) {
    return {
      unauthorized: true,
      summary: {
        status: 'error',
        summaryLine: 'Session expired. Sign in again to refresh.',
        items: [],
      },
    };
  }
  if (status === 429) {
    return makeRateLimitedResult();
  }
  if (!ok) {
    return {
      summary: {
        status: 'error',
        summaryLine: `Could not reach ${pluralLabel} (${status}).`,
        errorMessage: data?.error?.message || `Request failed with HTTP ${status}.`,
        items: [],
      },
    };
  }

  const files: any[] = Array.isArray(data?.files) ? data.files : [];
  if (files.length === 0) {
    return {
      summary: {
        status: 'empty',
        summaryLine: `No recent ${pluralLabel.toLowerCase()} found in your Drive.`,
        itemCount: 0,
        items: [],
        lastSyncedAt: nowTimeLabel(),
        fetchedAt: Date.now(),
      },
    };
  }

  const items: ServicePeekItem[] = files.map((file) => ({
    id: file.id,
    title: file.name || `Untitled ${singularLabel}`,
    subtitle: file.modifiedTime
      ? `Updated ${formatRelativeDate(file.modifiedTime)}`
      : singularLabel,
    timestamp: formatRelativeDate(file.modifiedTime),
    url: file.webViewLink,
  }));

  return {
    summary: {
      status: 'loaded',
      summaryLine: `${files.length} recent ${
        files.length === 1 ? singularLabel.toLowerCase() : pluralLabel.toLowerCase()
      } · Latest: ${items[0].title}`,
      itemCount: files.length,
      items,
      lastSyncedAt: nowTimeLabel(),
      fetchedAt: Date.now(),
    },
  };
}

async function fetchGmailSummary(accessToken: string): Promise<FetchSummaryResult> {
  const listRes = await fetchJson(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5&labelIds=INBOX',
    accessToken
  );
  if (listRes.status === 401) {
    return {
      unauthorized: true,
      summary: { status: 'error', summaryLine: 'Session expired.', items: [] },
    };
  }
  if (listRes.status === 429) {
    return makeRateLimitedResult();
  }
  if (!listRes.ok) {
    return {
      summary: {
        status: 'error',
        summaryLine: `Unable to load Gmail (${listRes.status}).`,
        errorMessage: listRes.data?.error?.message || 'Gmail API returned an error.',
        items: [],
      },
    };
  }

  const messages: { id: string }[] = Array.isArray(listRes.data?.messages)
    ? listRes.data.messages
    : [];
  const totalEstimate: number = listRes.data?.resultSizeEstimate ?? messages.length;

  if (messages.length === 0) {
    return {
      summary: {
        status: 'empty',
        summaryLine: 'Inbox is clear — no recent messages found.',
        itemCount: 0,
        items: [],
        lastSyncedAt: nowTimeLabel(),
        fetchedAt: Date.now(),
      },
    };
  }

  // Fetch lightweight metadata headers sequentially and stop immediately on 401 or 429
  const details: ServicePeekItem[] = [];
  for (const msg of messages.slice(0, 5)) {
    const detail = await fetchJson(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
      accessToken
    );
    if (detail.status === 401) {
      return {
        unauthorized: true,
        summary: { status: 'error', summaryLine: 'Session expired.', items: [] },
      };
    }
    if (detail.status === 429) {
      return makeRateLimitedResult();
    }
    if (!detail.ok || !detail.data) {
      details.push({
        id: msg.id,
        title: 'Inbox message',
        subtitle: 'Metadata unavailable',
      });
      continue;
    }
    const headers: { name: string; value: string }[] = detail.data.payload?.headers || [];
    const subject =
      headers.find((h) => h.name.toLowerCase() === 'subject')?.value || '(No subject)';
    const from = headers.find((h) => h.name.toLowerCase() === 'from')?.value || 'Unknown sender';
    const dateRaw = headers.find((h) => h.name.toLowerCase() === 'date')?.value;
    const cleanFrom = from.replace(/<[^>]+>/g, '').replace(/"/g, '').trim() || from;
    details.push({
      id: msg.id,
      title: subject,
      subtitle: cleanFrom,
      timestamp: dateRaw ? formatRelativeDate(dateRaw) : undefined,
      url: `https://mail.google.com/mail/u/0/#inbox/${msg.id}`,
    });
  }

  return {
    summary: {
      status: 'loaded',
      summaryLine: `${totalEstimate} inbox threads · Latest from ${details[0].subtitle}`,
      itemCount: totalEstimate,
      items: details,
      lastSyncedAt: nowTimeLabel(),
      fetchedAt: Date.now(),
    },
  };
}

async function fetchCalendarSummary(accessToken: string): Promise<FetchSummaryResult> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '6',
  });
  const res = await fetchJson(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    accessToken
  );
  if (res.status === 401) {
    return {
      unauthorized: true,
      summary: { status: 'error', summaryLine: 'Session expired.', items: [] },
    };
  }
  if (res.status === 429) {
    return makeRateLimitedResult();
  }
  if (!res.ok) {
    return {
      summary: {
        status: 'error',
        summaryLine: `Unable to load Calendar (${res.status}).`,
        errorMessage: res.data?.error?.message || 'Calendar API returned an error.',
        items: [],
      },
    };
  }

  const events: any[] = Array.isArray(res.data?.items) ? res.data.items : [];
  if (events.length === 0) {
    return {
      summary: {
        status: 'empty',
        summaryLine: 'No upcoming events scheduled on your primary calendar.',
        itemCount: 0,
        items: [],
        lastSyncedAt: nowTimeLabel(),
        fetchedAt: Date.now(),
      },
    };
  }

  const items: ServicePeekItem[] = events.map((ev) => {
    const startRaw = ev.start?.dateTime || ev.start?.date;
    return {
      id: ev.id,
      title: ev.summary || 'Untitled event',
      subtitle: ev.location || (ev.hangoutLink ? 'Includes Google Meet link' : 'Calendar event'),
      timestamp: formatRelativeDate(startRaw),
      url: ev.htmlLink,
    };
  });

  return {
    summary: {
      status: 'loaded',
      summaryLine: `${events.length} upcoming ${
        events.length === 1 ? 'event' : 'events'
      } · Next: ${items[0].title}`,
      itemCount: events.length,
      items,
      lastSyncedAt: nowTimeLabel(),
      fetchedAt: Date.now(),
    },
  };
}

async function fetchMeetSummary(accessToken: string): Promise<FetchSummaryResult> {
  const res = await fetchJson(
    'https://meet.googleapis.com/v2/conferenceRecords?pageSize=6',
    accessToken
  );
  if (res.status === 401) {
    return {
      unauthorized: true,
      summary: { status: 'error', summaryLine: 'Session expired.', items: [] },
    };
  }

  if (res.status === 429) {
    return makeRateLimitedResult();
  }

  const records: any[] =
    res.ok && Array.isArray(res.data?.conferenceRecords) ? res.data.conferenceRecords : [];

  if (records.length > 0) {
    const items: ServicePeekItem[] = records.map((rec, idx) => ({
      id: rec.name || `meet-${idx}`,
      title: rec.space ? `Meet Space (${rec.space.split('/').pop()})` : 'Google Meet Conference',
      subtitle: rec.endTime ? 'Completed conference' : 'Active Meet session',
      timestamp: formatRelativeDate(rec.startTime),
      url: 'https://meet.google.com/',
    }));
    return {
      summary: {
        status: 'loaded',
        summaryLine: `${records.length} recent Meet ${
          records.length === 1 ? 'conference' : 'conferences'
        } synced.`,
        itemCount: records.length,
        items,
        lastSyncedAt: nowTimeLabel(),
        fetchedAt: Date.now(),
      },
    };
  }

  // Fallback to upcoming Calendar events that contain a Google Meet hangoutLink
  const calParams = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '10',
  });
  const calRes = await fetchJson(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${calParams.toString()}`,
    accessToken
  );
  if (calRes.status === 401) {
    return {
      unauthorized: true,
      summary: { status: 'error', summaryLine: 'Session expired.', items: [] },
    };
  }
  if (calRes.status === 429) {
    return makeRateLimitedResult();
  }
  if (calRes.ok && Array.isArray(calRes.data?.items)) {
    const meetEvents = calRes.data.items.filter(
      (ev: any) => Boolean(ev.hangoutLink) || Boolean(ev.conferenceData)
    );
    if (meetEvents.length > 0) {
      const items: ServicePeekItem[] = meetEvents.slice(0, 6).map((ev: any) => ({
        id: ev.id,
        title: ev.summary || 'Scheduled Google Meet',
        subtitle: ev.hangoutLink || 'Google Meet conference',
        timestamp: formatRelativeDate(ev.start?.dateTime || ev.start?.date),
        url: ev.hangoutLink || ev.htmlLink,
      }));
      return {
        summary: {
          status: 'loaded',
          summaryLine: `${meetEvents.length} upcoming Meet ${
            meetEvents.length === 1 ? 'link' : 'links'
          } · Next: ${items[0].title}`,
          itemCount: meetEvents.length,
          items,
          lastSyncedAt: nowTimeLabel(),
          fetchedAt: Date.now(),
        },
      };
    }
  }

  return {
    summary: {
      status: 'empty',
      summaryLine: 'No recent Meet conferences or upcoming Meet links found.',
      itemCount: 0,
      items: [],
      lastSyncedAt: nowTimeLabel(),
      fetchedAt: Date.now(),
    },
  };
}

async function fetchChatSummary(accessToken: string): Promise<FetchSummaryResult> {
  const res = await fetchJson('https://chat.googleapis.com/v1/spaces?pageSize=6', accessToken);
  if (res.status === 401) {
    return {
      unauthorized: true,
      summary: { status: 'error', summaryLine: 'Session expired.', items: [] },
    };
  }
  if (res.status === 429) {
    return makeRateLimitedResult();
  }
  if (!res.ok) {
    const consoleUrl = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${FIREBASE_PROJECT_ID}`;
    const msg: string = res.data?.error?.message || '';
    const needsSetup = res.status === 404 || msg.toLowerCase().includes('chat app');
    return {
      summary: {
        status: 'enterprise_notice',
        summaryLine: needsSetup
          ? 'Google Chat requires a Workspace account & Chat app setup in Cloud Console.'
          : 'Google Chat API requires a Business or Enterprise Workspace account.',
        errorMessage:
          msg ||
          'Calling Google Chat with user authentication requires a Business/Enterprise Workspace account and a configured Chat app in Google Cloud Console.',
        helpUrl: consoleUrl,
        helpLabel: 'Open Google Chat API Configuration',
        items: [],
        lastSyncedAt: nowTimeLabel(),
        fetchedAt: Date.now(),
      },
    };
  }

  const spaces: any[] = Array.isArray(res.data?.spaces) ? res.data.spaces : [];
  if (spaces.length === 0) {
    return {
      summary: {
        status: 'empty',
        summaryLine: 'No Google Chat spaces found for this account.',
        itemCount: 0,
        items: [],
        lastSyncedAt: nowTimeLabel(),
        fetchedAt: Date.now(),
      },
    };
  }

  const items: ServicePeekItem[] = spaces.map((sp) => ({
    id: sp.name,
    title: sp.displayName || sp.name,
    subtitle: sp.spaceType ? `${sp.spaceType.replace(/_/g, ' ')}` : 'Chat space',
    url: 'https://chat.google.com/',
  }));

  return {
    summary: {
      status: 'loaded',
      summaryLine: `${spaces.length} active Chat ${spaces.length === 1 ? 'space' : 'spaces'} synced.`,
      itemCount: spaces.length,
      items,
      lastSyncedAt: nowTimeLabel(),
      fetchedAt: Date.now(),
    },
  };
}

async function fetchContactsSummary(accessToken: string): Promise<FetchSummaryResult> {
  const res = await fetchJson(
    'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,organizations&pageSize=6',
    accessToken
  );
  if (res.status === 401) {
    return {
      unauthorized: true,
      summary: { status: 'error', summaryLine: 'Session expired.', items: [] },
    };
  }
  if (res.status === 429) {
    return makeRateLimitedResult();
  }
  if (!res.ok) {
    return {
      summary: {
        status: 'error',
        summaryLine: `Unable to load Contacts (${res.status}).`,
        errorMessage: res.data?.error?.message || 'People API returned an error.',
        items: [],
      },
    };
  }

  const connections: any[] = Array.isArray(res.data?.connections) ? res.data.connections : [];
  const totalPeople: number = res.data?.totalPeople ?? connections.length;

  if (connections.length === 0) {
    return {
      summary: {
        status: 'empty',
        summaryLine: 'No saved contacts found in Google Contacts.',
        itemCount: 0,
        items: [],
        lastSyncedAt: nowTimeLabel(),
        fetchedAt: Date.now(),
      },
    };
  }

  const items: ServicePeekItem[] = connections.map((person) => {
    const name = person.names?.[0]?.displayName || 'Unnamed contact';
    const email = person.emailAddresses?.[0]?.value || person.organizations?.[0]?.name || 'Contact';
    return {
      id: person.resourceName,
      title: name,
      subtitle: email,
      url: 'https://contacts.google.com/',
    };
  });

  return {
    summary: {
      status: 'loaded',
      summaryLine: `${totalPeople} synced ${totalPeople === 1 ? 'contact' : 'contacts'} available.`,
      itemCount: totalPeople,
      items,
      lastSyncedAt: nowTimeLabel(),
      fetchedAt: Date.now(),
    },
  };
}

async function fetchTasksSummary(accessToken: string): Promise<FetchSummaryResult> {
  const listsRes = await fetchJson(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=5',
    accessToken
  );
  if (listsRes.status === 401) {
    return {
      unauthorized: true,
      summary: { status: 'error', summaryLine: 'Session expired.', items: [] },
    };
  }
  if (listsRes.status === 429) {
    return makeRateLimitedResult();
  }
  if (!listsRes.ok) {
    return {
      summary: {
        status: 'error',
        summaryLine: `Unable to load Tasks (${listsRes.status}).`,
        errorMessage: listsRes.data?.error?.message || 'Tasks API returned an error.',
        items: [],
      },
    };
  }

  const lists: any[] = Array.isArray(listsRes.data?.items) ? listsRes.data.items : [];
  if (lists.length === 0) {
    return {
      summary: {
        status: 'empty',
        summaryLine: 'No task lists found in Google Tasks.',
        itemCount: 0,
        items: [],
        lastSyncedAt: nowTimeLabel(),
        fetchedAt: Date.now(),
      },
    };
  }

  const primaryList = lists[0];
  const tasksRes = await fetchJson(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(primaryList.id)}/tasks?maxResults=6&showCompleted=false`,
    accessToken
  );
  if (tasksRes.status === 401) {
    return {
      unauthorized: true,
      summary: { status: 'error', summaryLine: 'Session expired.', items: [] },
    };
  }
  if (tasksRes.status === 429) {
    return makeRateLimitedResult();
  }
  const openTasks: any[] =
    tasksRes.ok && Array.isArray(tasksRes.data?.items) ? tasksRes.data.items : [];

  if (openTasks.length === 0) {
    return {
      summary: {
        status: 'empty',
        summaryLine: `${lists.length} task ${lists.length === 1 ? 'list' : 'lists'} · No open tasks in "${primaryList.title}".`,
        itemCount: 0,
        items: [],
        lastSyncedAt: nowTimeLabel(),
        fetchedAt: Date.now(),
      },
    };
  }

  const items: ServicePeekItem[] = openTasks.map((task) => ({
    id: task.id,
    title: task.title || 'Untitled task',
    subtitle: task.notes || primaryList.title,
    timestamp: task.due ? `Due ${formatRelativeDate(task.due)}` : undefined,
    url: 'https://tasks.google.com/',
  }));

  return {
    summary: {
      status: 'loaded',
      summaryLine: `${openTasks.length} open ${openTasks.length === 1 ? 'task' : 'tasks'} in ${primaryList.title}`,
      itemCount: openTasks.length,
      items,
      lastSyncedAt: nowTimeLabel(),
      fetchedAt: Date.now(),
    },
  };
}

export async function fetchServiceLiveSummary(
  serviceId: GoogleServiceId,
  accessToken: string | null
): Promise<FetchSummaryResult> {
  if (serviceId === 'keep') {
    return {
      summary: {
        status: 'enterprise_notice',
        summaryLine: 'Enterprise Workspace API required for direct sync; ready for Manager notes workflows.',
        errorMessage:
          'Google Keep API requires a Google Workspace Enterprise account with domain-wide delegation. Consumer @gmail.com accounts cannot query Keep notes directly via browser sign-in.',
        items: [],
      },
    };
  }

  if (serviceId === 'maps') {
    return {
      summary: {
        status: 'grounding_ready',
        summaryLine: 'Google Maps Data grounding ready for routes, travel times, and places.',
        items: [],
      },
    };
  }

  if (!accessToken) {
    return {
      summary: {
        status: 'idle',
        summaryLine: 'Sign in with Google Workspace to inspect live items.',
        items: [],
      },
    };
  }

  switch (serviceId) {
    case 'gmail':
      return fetchGmailSummary(accessToken);
    case 'calendar':
      return fetchCalendarSummary(accessToken);
    case 'meet':
      return fetchMeetSummary(accessToken);
    case 'chat':
      return fetchChatSummary(accessToken);
    case 'contacts':
      return fetchContactsSummary(accessToken);
    case 'drive':
      return fetchDriveCollection(accessToken, undefined, 'File', 'Files');
    case 'docs':
      return fetchDriveCollection(
        accessToken,
        'application/vnd.google-apps.document',
        'Doc',
        'Docs'
      );
    case 'sheets':
      return fetchDriveCollection(
        accessToken,
        'application/vnd.google-apps.spreadsheet',
        'Sheet',
        'Sheets'
      );
    case 'slides':
      return fetchDriveCollection(
        accessToken,
        'application/vnd.google-apps.presentation',
        'Deck',
        'Decks'
      );
    case 'forms':
      return fetchDriveCollection(
        accessToken,
        'application/vnd.google-apps.form',
        'Form',
        'Forms'
      );
    case 'tasks':
      return fetchTasksSummary(accessToken);
  }
}
