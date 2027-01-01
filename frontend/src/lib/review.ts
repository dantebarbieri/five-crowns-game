import type { AccountsClient } from '@danteb/accounts-client';
import type { Review } from '@/types';

/** Only an account's own summary can go to private history. No action log or names. */
export async function recordReview(
  client: AccountsClient | null,
  owner: string,
  ref: string,
  seat: number,
  review: Review,
) {
  const account = client?.getState().account;
  if (
    !client ||
    !account ||
    account.kind !== 'full' ||
    account.id !== owner ||
    !review.estimate ||
    !review.moves.length
  )
    return;
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(ref)) return;
  const { rating, lower, upper } = review.estimate;
  try {
    await client.api(`/v1/me/reviews/fivecrowns/${ref}`, {
      method: 'PUT',
      body: JSON.stringify({ seat, version: 'fc-1', decisions: review.moves.length, rating, lower, upper }),
    });
  } catch {
    // History may still be on its way. Opening the private replay tries again.
  }
}
