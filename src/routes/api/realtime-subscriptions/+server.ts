import { buildRequestOptions } from '$lib/datocms/queries';
import { json } from '@sveltejs/kit';
import { createChannel, RequestRefusedError, TooManyRequestsError } from 'datocms-listen';
import { handleUnexpectedError, invalidRequestResponse } from '../utils';
import type { RequestHandler } from './$types';

/**
 * This route handler creates a channel of the DatoCMS Real-time Updates API for
 * the browser. The API token stays on the server: the browser receives only the
 * URL of the channel, and opens it with no token.
 *
 * https://www.datocms.com/docs/real-time-updates-api/api-reference
 *
 * This route is public. It returns published content, or drafts if the visitor
 * is in Draft Mode. The browser sends only the query and its variables, and
 * this route sets all the other options, with the same function as the pages.
 */
export const POST: RequestHandler = async (event) => {
  const body = await event.request.json().catch(() => null);

  if (typeof body?.query !== 'string') {
    return invalidRequestResponse('Missing query', 400);
  }

  try {
    const { url } = await createChannel(body.query, {
      variables: body.variables,
      ...buildRequestOptions(event),
    });

    return json({ url });
  } catch (error) {
    // The browser tries again after a 429, and stops after any other 4xx status
    if (error instanceof TooManyRequestsError || error instanceof RequestRefusedError) {
      const response = invalidRequestResponse(error.message, error.response.status);
      const retryAfter = error.response.headers.get('Retry-After');

      if (retryAfter) {
        response.headers.set('Retry-After', retryAfter);
      }

      return response;
    }

    return handleUnexpectedError(error);
  }
};
