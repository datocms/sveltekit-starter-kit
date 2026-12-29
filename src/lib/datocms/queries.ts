import { env as privateEnv } from '$env/dynamic/private';
import { isDraftModeEnabled } from '$lib/draftMode.server';
import { executeQuery } from '@datocms/cda-client';
import type { QuerySubscriptionOptions } from '@datocms/svelte';
import type { RequestEvent } from '@sveltejs/kit';
import type { TadaDocumentNode } from 'gql.tada';
import { print } from 'graphql';

/**
 * Returns the options of a request to DatoCMS: drafts if the visitor is in Draft
 * Mode, published content otherwise.
 *
 * The result contains the API token, so do not return it from a `load` function:
 * SvelteKit sends the result of `load` to the browser.
 */
export function buildRequestOptions(event: RequestEvent) {
  const draftModeEnabled = isDraftModeEnabled(event);

  return {
    token: privateEnv.PRIVATE_DATOCMS_READONLY_API_TOKEN,
    includeDrafts: draftModeEnabled,
    excludeInvalid: true,
    /*
     * Enable content-link for draft content only. This embeds stega-encoded
     * metadata in text fields, which the @datocms/content-link package uses
     * to create click-to-edit overlays. When editors click on content, they're
     * taken directly to the corresponding field in the DatoCMS editor.
     *
     * This works both:
     * - On the standalone website (opens DatoCMS in a new tab)
     * - Inside the Web Previews plugin Visual mode (opens field in side panel)
     *
     * Only enabled for draft content to avoid the overhead in production.
     */
    contentLink: draftModeEnabled ? ('v1' as const) : undefined,
    baseEditingUrl: draftModeEnabled ? privateEnv.PRIVATE_DATOCMS_BASE_EDITING_URL : undefined,
  };
}

/**
 * Returns options required to initialize real-time subscriptions to draft content using
 * the `querySubscription` store.
 *
 * Pages and layouts can use this function in their `load` server functions.
 *
 * Read more: https://github.com/datocms/datocms-svelte/tree/main/src/lib/stores/querySubscription
 */
export async function generateRealtimeSubscription<Result, Variables>(
  event: RequestEvent,
  query: TadaDocumentNode<Result, Variables>,
  variables?: Variables,
): Promise<QuerySubscriptionOptions<Result, Variables>> {
  const data = await executeQuery(query, { variables, ...buildRequestOptions(event) });

  // If Draft Mode is not active, there is no need to activate the
  // subscriptions: we simply return the data
  if (!isDraftModeEnabled(event)) {
    return {
      enabled: false,
      initialData: data,
    };
  }

  // Enable the subscription. The browser sends the query and its variables to
  // the /api/realtime-subscriptions route, which sets all the other options
  return {
    enabled: true,
    query: print(query),
    variables,
    initialData: data,
    channelCreationUrl: '/api/realtime-subscriptions',
  };
}
