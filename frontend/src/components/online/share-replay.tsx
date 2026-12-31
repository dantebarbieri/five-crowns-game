import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Link2, Link2Off, Share2 } from 'lucide-react';
import {
  copyLink,
  hasShareSheet,
  openShareSheet,
  replayLink,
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

/** Turns a finished game into a link anyone can open. Nothing for people who cannot share it. */
export function ShareReplay({ id, ...button }: { id: string } & Pick<React.ComponentProps<typeof Button>, 'size' | 'variant'>) {
  const { account, getToken } = useAccount();
  const accountId = account?.id;
  const [link, setLink] = useState<ReplayLink | undefined>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const changed = useRef(false);

  useEffect(() => {
    setLink(undefined);
    if (!accountId) return;
    let current = true;
    void (async () => {
      const token = await getToken();
      // Without an answer there is no telling whether the button would work.
      const found = token ? await replayLink(id, token).catch(() => undefined) : undefined;
      if (current) setLink(found);
    })();
    return () => {
      current = false;
    };
  }, [id, accountId, getToken]);

  // The button just pressed is gone, and the next one is what they came for.
  useEffect(() => {
    if (changed.current) next.current?.focus();
    changed.current = false;
  }, [link]);

  if (link === undefined) return null;

  const change = async (method: 'POST' | 'DELETE') => {
    setBusy(true);
    setNote('');
    setProblem('');
    try {
      const token = await getToken();
      if (!token) throw new Error('Your account is not connected. Connect it and try again.');
      const now = await replayLink(id, token, method);
      if (now === undefined) throw new Error('This game cannot be shared any more.');
      changed.current = true;
      setLink(now);
      setNote(now ? 'The link is ready.' : 'Sharing is off. The old link no longer works.');
    } catch (error) {
      setProblem(errorText(error));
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
          <Button ref={next} size="lg" disabled={busy} onClick={() => void change('POST')}>
            <Link2 aria-hidden /> Make a link
          </Button>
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
