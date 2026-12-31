import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Link2, Link2Off, Share2 } from 'lucide-react';
import {
  copyLink,
  hasShareSheet,
  openShareSheet,
  replayLink,
  ReplayShareError,
  type ReplayLink,
} from '@danteb/accounts-client/replay-share';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { useAccount } from '@/lib/accounts';
import { errorText } from '@/lib/engine';
import { AccountBusy, SignedOut } from '@/lib/server';

/** How long to wait before asking again whether a game can be shared. */
const RETRY_MS = 10_000;

/** Reads, makes or stops the player's link. Without an account there is none. */
const linkTo = (localRef: string, method?: 'POST' | 'DELETE') => async (token: string | null) => {
  if (!token) throw new SignedOut();
  try {
    return await replayLink({ game: 'fivecrowns', localRef, token, method });
  } catch (error) {
    throw error instanceof ReplayShareError && error.status === 503 ? new AccountBusy() : error;
  }
};

/** Turns a finished game into a link anyone can open. Nothing for people who cannot share it. */
export function ShareReplay({ id, ...button }: { id: string } & Pick<React.ComponentProps<typeof Button>, 'size' | 'variant'>) {
  const { account, ask, needToken } = useAccount();
  const accountId = account?.id;
  const [link, setLink] = useState<ReplayLink | undefined>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const [tries, setTries] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const changed = useRef(false);

  useEffect(() => {
    setLink(undefined);
    if (!accountId) return;
    let current = true;
    let timer = 0;
    ask(linkTo(id)).then(
      (found) => current && setLink(found),
      // Without an answer there is no telling whether the button would work.
      () => {
        if (current) timer = window.setTimeout(() => setTries((n) => n + 1), RETRY_MS);
      },
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [id, accountId, ask, tries]);

  // The button just pressed is gone, and the next one is what they came for.
  useEffect(() => {
    if (changed.current) next.current?.focus();
    changed.current = false;
  }, [link]);

  // The dialog stays until it has said why sharing stopped working.
  if (link === undefined && !busy && !problem) return null;

  const change = async (method: 'POST' | 'DELETE') => {
    setBusy(true);
    setNote('');
    setProblem('');
    try {
      const now = await ask(linkTo(id, method));
      if (now === undefined) {
        // The server gives the same answer to someone whose session has ended.
        await needToken(true);
        throw new Error('This game cannot be shared any more.');
      }
      changed.current = true;
      setLink(now);
      setNote(now ? 'The link is ready.' : 'Sharing is off. The old link no longer works.');
    } catch (error) {
      setProblem(error instanceof SignedOut ? 'You are not signed in anymore. Sign in again to share this game.' : errorText(error));
    }
    setBusy(false);
  };
  // Both run straight from the tap, because iPhones refuse them after any waiting.
  const copy = async (url: string) => {
    setProblem('');
    const copied = await copyLink(url, field.current);
    setNote(copied ? 'Link copied.' : 'The link is selected, so you can copy it yourself.');
  };
  const send = async (url: string) => {
    setProblem('');
    if (!(await openShareSheet(url, 'Five Crowns replay'))) await copy(url);
  };
  const sheet = hasShareSheet();

  return (
    <Dialog
      onOpenChange={() => {
        setNote('');
        setProblem('');
      }}
    >
      <DialogTrigger asChild>
        <Button {...button}>
          <Share2 aria-hidden /> Share replay
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share replay</DialogTitle>
          <DialogDescription className="text-base text-foreground">
            Anyone with the link can watch this whole game and see every hand, with your name but nobody else’s.
          </DialogDescription>
        </DialogHeader>
        {link ? (
          <>
            <label className="block text-sm font-medium">
              Link to this game
              <Input
                ref={field}
                className="mt-1.5"
                readOnly
                value={link}
                onFocus={(e) => e.target.setSelectionRange(0, e.target.value.length)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {sheet && (
                <Button ref={next} size="lg" className="grow" onClick={() => void send(link)}>
                  <Share2 aria-hidden /> Send link
                </Button>
              )}
              <Button
                ref={sheet ? undefined : next}
                size="lg"
                className="grow"
                variant={sheet ? 'outline' : 'default'}
                onClick={() => void copy(link)}
              >
                {note === 'Link copied.' ? <Check aria-hidden /> : <Copy aria-hidden />} Copy link
              </Button>
            </div>
            <div className="space-y-2 border-t pt-4">
              <p className="text-sm text-muted-foreground">
                The link works until you stop sharing.
                {account?.kind === 'guest' &&
                  ' You are a guest, so only this browser can stop it. Save your account to do that anywhere.'}
              </p>
              <Button size="lg" variant="outline" disabled={busy} onClick={() => void change('DELETE')}>
                <Link2Off aria-hidden /> Stop sharing
              </Button>
            </div>
          </>
        ) : (
          link === null && (
            <Button ref={next} size="lg" disabled={busy} onClick={() => void change('POST')}>
              <Link2 aria-hidden /> Make a link
            </Button>
          )
        )}
        <p role="status" className="text-sm empty:hidden">
          {note}
        </p>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
