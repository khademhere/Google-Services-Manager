import type { ChecklistTaskItem } from '../types/chat';
import type { GoogleServiceId } from '../types/workspace';

import { RATE_LIMIT_MESSAGE } from '../utils/summaryCache';

export interface WorkspaceActionResult {
  ok: boolean;
  message: string;
  url?: string;
  extra?: Record<string, unknown>;
  unauthorized?: boolean;
  rateLimited?: boolean;
}

/**
 * Encodes an RFC 2822 email message into UTF-8 safe URL-safe base64 for Gmail API.
 */
export function encodeMimeEmailBase64Url(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
}): string {
  const cleanHeader = (val: string) => val.replace(/[\r\n]+/g, ' ').trim();
  const lines = [
    `To: ${cleanHeader(params.to)}`,
    ...(params.cc && params.cc.trim() ? [`Cc: ${cleanHeader(params.cc)}`] : []),
    `Subject: ${cleanHeader(params.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    params.body,
  ];
  const raw = lines.join('\r\n');

  const bytes = new TextEncoder().encode(raw);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');

  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Builds valid ISO-8601 start/end timestamps from YYYY-MM-DD and HH:MM strings.
 */
export function buildCalendarDateTimes(
  date: string,
  startTime: string,
  endTime: string
): { startIso: string; endIso: string; timeZone: string } {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
    ? date.trim()
    : new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const safeStart = /^\d{2}:\d{2}$/.test(startTime.trim()) ? startTime.trim() : '10:00';
  const safeEnd = /^\d{2}:\d{2}$/.test(endTime.trim()) ? endTime.trim() : '10:30';

  const startDate = new Date(`${safeDate}T${safeStart}:00`);
  let endDate = new Date(`${safeDate}T${safeEnd}:00`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    const fallbackStart = new Date(Date.now() + 86400000);
    const fallbackEnd = new Date(fallbackStart.getTime() + 30 * 60 * 1000);
    return {
      startIso: fallbackStart.toISOString(),
      endIso: fallbackEnd.toISOString(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    };
  }
  if (endDate <= startDate) {
    endDate = new Date(startDate.getTime() + 30 * 60 * 1000);
  }
  return {
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  };
}

async function googleApiRequest(
  url: string,
  accessToken: string,
  init: RequestInit
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null }> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { ok: res.ok, status: res.status, data };
}

function extractApiError(data: Record<string, unknown> | null, status: number): string {
  if (status === 429) return `${RATE_LIMIT_MESSAGE}.`;
  const errObj = data?.error as { message?: string } | undefined;
  if (errObj?.message) return errObj.message;
  if (status === 401) return 'Your Google Workspace session expired. Please sign in again.';
  if (status === 403) return 'Additional Workspace permission is required. Try signing out and back in.';
  return `Google API request failed (${status}).`;
}

export async function sendGmailMessage(
  accessToken: string,
  params: { to: string; cc?: string; subject: string; body: string }
): Promise<WorkspaceActionResult> {
  const raw = encodeMimeEmailBase64Url(params);
  const res = await googleApiRequest(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    accessToken,
    { method: 'POST', body: JSON.stringify({ raw }) }
  );
  if (!res.ok) {
    return {
      ok: false,
      unauthorized: res.status === 401,
      rateLimited: res.status === 429,
      message: extractApiError(res.data, res.status),
    };
  }
  const msgId = typeof res.data?.id === 'string' ? res.data.id : '';
  return {
    ok: true,
    message: `Email sent to ${params.to || 'recipient'}.`,
    url: msgId
      ? `https://mail.google.com/mail/u/0/#sent/${msgId}`
      : 'https://mail.google.com/mail/u/0/#sent',
  };
}

export async function saveGmailDraft(
  accessToken: string,
  params: { to: string; cc?: string; subject: string; body: string }
): Promise<WorkspaceActionResult> {
  const raw = encodeMimeEmailBase64Url(params);
  const res = await googleApiRequest(
    'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
    accessToken,
    { method: 'POST', body: JSON.stringify({ message: { raw } }) }
  );
  if (!res.ok) {
    return {
      ok: false,
      unauthorized: res.status === 401,
      rateLimited: res.status === 429,
      message: extractApiError(res.data, res.status),
    };
  }
  return {
    ok: true,
    message: 'Saved to your Gmail Drafts.',
    url: 'https://mail.google.com/mail/u/0/#drafts',
  };
}

export async function createCalendarEventWithMeet(
  accessToken: string,
  params: {
    summary: string;
    date: string;
    startTime: string;
    endTime: string;
    location?: string;
    description?: string;
    attendees?: string[];
    includeMeet?: boolean;
  }
): Promise<WorkspaceActionResult> {
  const { startIso, endIso, timeZone } = buildCalendarDateTimes(
    params.date,
    params.startTime,
    params.endTime
  );

  const eventBody: Record<string, unknown> = {
    summary: params.summary || 'Workspace Event',
    location: params.location || undefined,
    description: params.description || undefined,
    start: { dateTime: startIso, timeZone },
    end: { dateTime: endIso, timeZone },
  };

  const validAttendees = (params.attendees ?? [])
    .map((e) => e.trim())
    .filter((e) => e.includes('@'))
    .map((email) => ({ email }));
  if (validAttendees.length > 0) {
    eventBody.attendees = validAttendees;
  }

  if (params.includeMeet) {
    eventBody.conferenceData = {
      createRequest: {
        requestId: `gsm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    };
  }

  const endpoint = params.includeMeet
    ? 'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1'
    : 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

  const res = await googleApiRequest(endpoint, accessToken, {
    method: 'POST',
    body: JSON.stringify(eventBody),
  });

  if (!res.ok) {
    return {
      ok: false,
      unauthorized: res.status === 401,
      rateLimited: res.status === 429,
      message: extractApiError(res.data, res.status),
    };
  }

  const eventUrl =
    typeof res.data?.htmlLink === 'string'
      ? res.data.htmlLink
      : 'https://calendar.google.com';
  const meetUrl =
    typeof res.data?.hangoutLink === 'string' ? res.data.hangoutLink : '';

  return {
    ok: true,
    message: meetUrl
      ? 'Calendar event & Google Meet link created.'
      : 'Calendar event created.',
    url: eventUrl,
    extra: { meetUrl, eventUrl },
  };
}

export async function createMeetSpace(accessToken: string): Promise<WorkspaceActionResult> {
  const res = await googleApiRequest('https://meet.googleapis.com/v2/spaces', accessToken, {
    method: 'POST',
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    return {
      ok: false,
      unauthorized: res.status === 401,
      rateLimited: res.status === 429,
      message: extractApiError(res.data, res.status),
    };
  }
  const meetUrl =
    typeof res.data?.meetingUri === 'string'
      ? res.data.meetingUri
      : 'https://meet.google.com';
  const meetingCode =
    typeof res.data?.meetingCode === 'string' ? res.data.meetingCode : '';

  return {
    ok: true,
    message: 'Google Meet room is live and ready to join.',
    url: meetUrl,
    extra: { meetUrl, meetingCode },
  };
}

export async function sendChatMessage(
  accessToken: string,
  params: { spaceId: string; messageText: string }
): Promise<WorkspaceActionResult> {
  if (!params.spaceId) {
    return {
      ok: false,
      message: 'Select a Google Chat space (or open Google Chat directly) before sending.',
    };
  }
  const res = await googleApiRequest(
    `https://chat.googleapis.com/v1/${params.spaceId}/messages`,
    accessToken,
    { method: 'POST', body: JSON.stringify({ text: params.messageText }) }
  );
  if (!res.ok) {
    return {
      ok: false,
      unauthorized: res.status === 401,
      rateLimited: res.status === 429,
      message: extractApiError(res.data, res.status),
    };
  }
  return {
    ok: true,
    message: 'Message posted to Google Chat.',
    url: 'https://chat.google.com',
  };
}

export async function createWorkspaceFile(
  accessToken: string,
  params: {
    serviceId: GoogleServiceId;
    title: string;
    summary?: string;
    highlights?: string[];
    contentDraft?: string;
    sheetHeaders?: string[];
    sheetRows?: string[][];
  }
): Promise<WorkspaceActionResult> {
  if (params.serviceId === 'docs' || params.serviceId === 'drive') {
    const createRes = await googleApiRequest(
      'https://docs.googleapis.com/v1/documents',
      accessToken,
      { method: 'POST', body: JSON.stringify({ title: params.title || 'Untitled Document' }) }
    );
    if (!createRes.ok) {
      return {
        ok: false,
        unauthorized: createRes.status === 401,
        rateLimited: createRes.status === 429,
        message: extractApiError(createRes.data, createRes.status),
      };
    }
    const documentId = String(createRes.data?.documentId || '');
    const bodyText =
      params.contentDraft?.trim() ||
      [
        params.summary || '',
        ...(params.highlights ?? []).map((h) => `• ${h}`),
      ]
        .filter(Boolean)
        .join('\n\n');

    if (documentId && bodyText) {
      await googleApiRequest(
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            requests: [
              {
                insertText: {
                  location: { index: 1 },
                  text: `${bodyText}\n`,
                },
              },
            ],
          }),
        }
      );
    }

    return {
      ok: true,
      message: `Created "${params.title}" in Google Docs.`,
      url: documentId
        ? `https://docs.google.com/document/d/${documentId}/edit`
        : 'https://docs.google.com',
    };
  }

  if (params.serviceId === 'sheets') {
    const createRes = await googleApiRequest(
      'https://sheets.googleapis.com/v4/spreadsheets',
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ properties: { title: params.title || 'Untitled Spreadsheet' } }),
      }
    );
    if (!createRes.ok) {
      return {
        ok: false,
        unauthorized: createRes.status === 401,
        rateLimited: createRes.status === 429,
        message: extractApiError(createRes.data, createRes.status),
      };
    }
    const spreadsheetId = String(createRes.data?.spreadsheetId || '');
    const sheetsArr = Array.isArray(createRes.data?.sheets)
      ? (createRes.data?.sheets as Array<{ properties?: { title?: string } }>)
      : [];
    const firstSheetTitle = sheetsArr[0]?.properties?.title || 'Sheet1';

    const rowsToWrite: string[][] = [];
    if (params.sheetHeaders && params.sheetHeaders.length > 0) {
      rowsToWrite.push(params.sheetHeaders);
    }
    if (params.sheetRows && params.sheetRows.length > 0) {
      rowsToWrite.push(...params.sheetRows);
    } else if (params.highlights && params.highlights.length > 0) {
      rowsToWrite.push(['Item', 'Status']);
      for (const h of params.highlights) {
        rowsToWrite.push([h, 'Planned']);
      }
    }

    if (spreadsheetId && rowsToWrite.length > 0) {
      const safeRange = `'${firstSheetTitle.replace(/'/g, "''")}'!A1`;
      await googleApiRequest(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(safeRange)}?valueInputOption=USER_ENTERED`,
        accessToken,
        { method: 'PUT', body: JSON.stringify({ values: rowsToWrite }) }
      );
    }

    return {
      ok: true,
      message: `Created "${params.title}" in Google Sheets.`,
      url:
        typeof createRes.data?.spreadsheetUrl === 'string'
          ? createRes.data.spreadsheetUrl
          : spreadsheetId
            ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`
            : 'https://sheets.google.com',
    };
  }

  if (params.serviceId === 'slides') {
    const createRes = await googleApiRequest(
      'https://slides.googleapis.com/v1/presentations',
      accessToken,
      { method: 'POST', body: JSON.stringify({ title: params.title || 'Untitled Deck' }) }
    );
    if (!createRes.ok) {
      return {
        ok: false,
        unauthorized: createRes.status === 401,
        rateLimited: createRes.status === 429,
        message: extractApiError(createRes.data, createRes.status),
      };
    }
    const presentationId = String(createRes.data?.presentationId || '');
    return {
      ok: true,
      message: `Created "${params.title}" in Google Slides.`,
      url: presentationId
        ? `https://docs.google.com/presentation/d/${presentationId}/edit`
        : 'https://slides.google.com',
    };
  }

  if (params.serviceId === 'forms') {
    const createRes = await googleApiRequest(
      'https://forms.googleapis.com/v1/forms',
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          info: {
            title: params.title || 'Untitled Form',
            documentTitle: params.title || 'Untitled Form',
          },
        }),
      }
    );
    if (!createRes.ok) {
      return {
        ok: false,
        unauthorized: createRes.status === 401,
        rateLimited: createRes.status === 429,
        message: extractApiError(createRes.data, createRes.status),
      };
    }
    const formId = String(createRes.data?.formId || '');
    const questions = (params.highlights ?? []).slice(0, 8);
    if (formId && (params.summary || questions.length > 0)) {
      const requests: Array<Record<string, unknown>> = [];
      if (params.summary) {
        requests.push({
          updateFormInfo: {
            info: { description: params.summary },
            updateMask: 'description',
          },
        });
      }
      questions.forEach((q, index) => {
        requests.push({
          createItem: {
            item: {
              title: q,
              questionItem: {
                question: {
                  required: false,
                  textQuestion: { paragraph: false },
                },
              },
            },
            location: { index },
          },
        });
      });

      await googleApiRequest(
        `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}:batchUpdate`,
        accessToken,
        { method: 'POST', body: JSON.stringify({ requests }) }
      );
    }

    return {
      ok: true,
      message: `Created "${params.title}" in Google Forms.`,
      url: formId
        ? `https://docs.google.com/forms/d/${formId}/edit`
        : 'https://forms.google.com',
    };
  }

  return {
    ok: false,
    message: 'Unsupported Workspace file service.',
  };
}

export async function createGoogleTasksChecklist(
  accessToken: string,
  tasks: ChecklistTaskItem[]
): Promise<WorkspaceActionResult> {
  const validTasks = tasks.filter((t) => t.title.trim().length > 0);
  if (validTasks.length === 0) {
    return { ok: false, message: 'Add at least one task item first.' };
  }

  let createdCount = 0;
  for (const task of validTasks) {
    const payload: Record<string, unknown> = {
      title: task.title.trim(),
      status: task.completed ? 'completed' : 'needsAction',
    };
    if (task.due && /^\d{4}-\d{2}-\d{2}$/.test(task.due.trim())) {
      payload.due = `${task.due.trim()}T00:00:00.000Z`;
    }
    const res = await googleApiRequest(
      'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks',
      accessToken,
      { method: 'POST', body: JSON.stringify(payload) }
    );
    if (!res.ok) {
      return {
        ok: false,
        unauthorized: res.status === 401,
        rateLimited: res.status === 429,
        message: extractApiError(res.data, res.status),
      };
    }
    createdCount += 1;
  }

  return {
    ok: true,
    message: `Added ${createdCount} task${createdCount === 1 ? '' : 's'} to Google Tasks.`,
    url: 'https://tasks.google.com',
  };
}

export async function toggleGoogleTaskCompletion(
  accessToken: string,
  params: { taskListId: string; googleTaskId: string; completed: boolean }
): Promise<WorkspaceActionResult> {
  const res = await googleApiRequest(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(params.taskListId)}/tasks/${encodeURIComponent(params.googleTaskId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: params.completed ? 'completed' : 'needsAction',
      }),
    }
  );
  if (!res.ok) {
    return {
      ok: false,
      unauthorized: res.status === 401,
      rateLimited: res.status === 429,
      message: extractApiError(res.data, res.status),
    };
  }
  return {
    ok: true,
    message: params.completed ? 'Marked task completed in Google Tasks.' : 'Marked task active in Google Tasks.',
  };
}
