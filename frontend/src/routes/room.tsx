import { NextBand } from '@/components/bars';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Board } from '@/components/game/board';
import type { SeatBot } from '@/components/game/bot-badge';
import { GameOptions } from '@/components/game/game-options';
import { WhatIfButton } from '@/components/game/what-if';
import { AccountBar } from '@/components/online/account-bar';
import { Clock } from '@/components/online/clock';
import { Lobby } from '@/components/online/lobby';
import { roomPath, useMatch } from '@/components/online/match';
import { ShareReplay } from '@/components/online/share-replay';
import { GameReview } from '@/components/game/review';
import { recordReview } from '@/lib/review';
import { SiteFooter, SiteHeader } from '@/components/site-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { useAccount, useOnline, useWaited } from '@/lib/accounts';
import { rankName } from '@/lib/cards';
import { errorText, ruleSet } from '@/lib/engine';
import {
  api,
  forgetRoom,
  heldSeat,
  holdRoom,
  savedName,
  saveName,
  type HeldSeat,
  type LobbyPlayer,
  type MyRoom,
  type RoomInfo,
  type RoomState,
  type SeatGrant,
} from '@/lib/server';
import { useSettings } from '@/lib/settings';
import { isPlaying } from '@/lib/table';
import { useRoom, type OnlineGame } from '@/lib/use-room';

const GOLD = 'bg-[#f0bd4e] font-semibold text-[#3a2500] hover:bg-[#f7cd6d]';

function Page({ children, account }: { children: ReactNode; account?: boolean }) {
  return (
    <>
      <SiteHeader />
      {account && <AccountBar />}
      <main className="mx-auto max-w-5xl gutter py-6">{children}</main>
      <SiteFooter />
    </>
  );
}

/** `account` also shows who is signed in, for pages where that matters. */
function Message({ title, children, account }: { title: string; children: ReactNode; account?: boolean }) {
  return (
    <Page account={account}>
      <div className="max-w-lg space-y-4">
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        {children}
      </div>
    </Page>
  );
}

const names = (list: string[]) =>
  list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;

/** The seat that whoever is signed in has at this table, wherever they took it. */
async function seatOf(ask: ReturnType<typeof useAccount>['ask'], code: string): Promise<string | undefined> {
  const mine = await ask(async (token) => (token ? await api<MyRoom[]>('/me/rooms', token) : []));
  return mine.find((r) => r.room_code === code)?.session_token;
}

/** Ask for a seat, or take the one this account already has. */
function Join({ code, onSeat }: { code: string; onSeat: () => void }) {
  const { meta, unreachable } = useOnline();
  const { account, status, client, ask } = useAccount();
  const { state: match } = useMatch();
  const [info, setInfo] = useState<RoomInfo | null>(null);
  const [name, setName] = useState(savedName);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The account that is known to have no seat here, or could not be asked about. */
  const [checked, setChecked] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const waited = useWaited();
  const accountId = account?.id;
  const matched = roomPath(match.url)?.toUpperCase() === `/ROOMS/${code}`;
  const accountsOn = meta === null ? !unreachable : !!meta.accounts;
  const pending = account
    ? checked !== account.id
    : accountsOn && !waited && (status === 'idle' || status === 'connecting');

  const enter = useCallback(
    async (how: 'join' | 'spectate', player_name: string) => {
      setBusy(true);
      setProblem(null);
      try {
        await ask(async (token, owner) => {
          const grant = await api<SeatGrant>(`/rooms/${encodeURIComponent(code)}/${how}`, token, { player_name });
          holdRoom(code, grant.session_token, owner);
        });
        onSeat();
      } catch (error) {
        setProblem(errorText(error));
        setBusy(false);
      }
    },
    [code, ask, onSeat],
  );

  useEffect(() => {
    let current = true;
    api<RoomInfo>(`/rooms/${encodeURIComponent(code)}`).then(
      (next) => current && setInfo(next),
      (error) => current && setProblem(errorText(error)),
    );
    return () => {
      current = false;
    };
  }, [code]);

  useEffect(() => {
    if (!accountId) return;
    let current = true;
    let timer = 0;
    seatOf(ask, code).then(
      (seat) => {
        if (!current) return;
        setProblem(null);
        if (seat) {
          holdRoom(code, seat, accountId);
          onSeat();
        } else {
          if (matched) void enter('join', '');
          setChecked(accountId);
        }
      },
      (error) => {
        if (!current) return;
        setProblem(errorText(error));
        setChecked(accountId);
        timer = window.setTimeout(() => setTries((n) => n + 1), 5000);
      },
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [accountId, matched, code, ask, enter, onSeat, tries]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    saveName(name);
    void enter('join', name.trim());
  };

  if (!info || pending) {
    return (
      <Message title={problem ? 'This table will not open' : `Table ${code}`}>
        {problem ? (
          <>
            <p role="alert">{problem}</p>
            <Button asChild>
              <Link to="/online">Find another table</Link>
            </Button>
          </>
        ) : (
          <p>Loading…</p>
        )}
      </Message>
    );
  }
  return (
    <Message title={`Join table ${code}`} account>
      <p>
        {ruleSet(info.rules).name}, {info.players_joined} of {info.num_players} seats taken.{' '}
        {!info.joinable &&
          (info.phase === 'lobby' ? 'You can still watch.' : 'The game has already started, but you can watch.')}
      </p>
      {client && status === 'ready' && !account && (
        <p>
          Do you have a seat here already?{' '}
          <a href={client.loginUrl()} className="inline-flex items-center underline underline-offset-4 touch:min-h-11">
            Sign in to get back to it
          </a>
        </p>
      )}
      <form onSubmit={submit} className="space-y-4">
        {account ? (
          <p>Playing as {account.name}.</p>
        ) : (
          <label className="block text-sm font-medium">
            Your name
            <Input
              className="mt-1.5"
              value={name}
              maxLength={20}
              autoComplete="nickname"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {info.joinable && (
            <Button size="lg" type="submit" disabled={busy}>
              Take a seat
            </Button>
          )}
          <Button
            size="lg"
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              saveName(name);
              void enter('spectate', name.trim());
            }}
          >
            Just watch
          </Button>
        </div>
      </form>
    </Message>
  );
}

/** Reading the scores between rounds, until everyone is done. */
function Between({
  room,
  you,
  game,
  onReady,
  whatIf,
}: {
  room: RoomState;
  you: number | null;
  game: OnlineGame;
  onReady: () => void;
  whatIf: ReactNode;
}) {
  const waiting = room.players.filter(
    (p) => p.player_type.kind === 'Human' && p.connected && !p.away && !p.forfeited && !game.ready.includes(p.slot),
  );
  const ready = you === null || game.ready.includes(you) || room.players[you].forfeited;
  return (
    <NextBand>
      {!ready && (
        <Button size="lg" className={`${GOLD} px-3 whitespace-normal max-sm:grow max-sm:basis-44 sm:px-6`} onClick={onReady}>
          Ready for round {game.view.round + 2}: {rankName(game.view.wild_rank + 1)}s wild
        </Button>
      )}
      {whatIf}
      <p className="flex-1 px-1 text-sm max-sm:basis-2/3" role="status">
        {ready && waiting.length > 0
          ? `Waiting for ${names(waiting.map((p) => p.name))}.`
          : ready
            ? 'Dealing…'
            : 'The next round starts when everyone is ready.'}
      </p>
      <Clock deadline={game.deadline} mine={false} />
    </NextBand>
  );
}

function Notices({ notes }: { notes: (string | false | null)[] }) {
  const shown = notes.filter((n) => typeof n === 'string');
  if (shown.length === 0) return null;
  return (
    <div role="status" className="rounded-lg bg-[#ffe9ad] px-3 py-1.5 text-sm text-[#4a2d00]">
      {shown.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </div>
  );
}

/** The bot that plays for a seat now, if any. */
function botIn({ player_type: type, away, forfeited, stand_in }: LobbyPlayer): SeatBot | null {
  if (type.kind === 'Bot') return { strategy: type.strategy, standsIn: forfeited ? 'left' : undefined };
  return away ? { strategy: stand_in ?? null, standsIn: 'away' } : null;
}

/** The token for a seat that belongs to no account. */
const nobody = async () => null;

/** Set while someone is on their way back through a party link, until a table lets them in. */
let returning = false;

function Seated({ code, held, onLost }: { code: string; held: HeldSeat; onLost: () => void }) {
  const { session, account: owner } = held;
  const { meta, unreachable, retry } = useOnline();
  const { account, client, needToken } = useAccount();
  const [settings, update] = useSettings();
  const known = meta !== null && (!owner || !meta.accounts || client !== null);
  const { link, room, you, game, problem, updating, send, act, arrange, reconnect } = useRoom(
    code,
    session,
    owner ? needToken : nobody,
    known,
  );
  useEffect(() => {
    if (!unreachable) return;
    const timer = setTimeout(retry, 5000);
    return () => clearTimeout(timer);
  }, [unreachable, retry]);
  const navigate = useNavigate();
  const [partyLink, setPartyLink] = useState(held.partyLink);
  const [returned, setReturned] = useState(returning);
  const party = room?.party;
  const myName = you === null ? undefined : room?.players[you]?.name;
  useEffect(() => {
    if (!party) return;
    const path = `/party/${party}${myName ? `#name=${encodeURIComponent(myName)}` : ''}`;
    setPartyLink(path);
    holdRoom(code, session, owner, path);
  }, [party, myName, code, session, owner]);
  useEffect(() => {
    if (link.state === 'gone') forgetRoom(code);
    if (link.state !== 'open') return;
    returning = false;
    setReturned(false);
  }, [link.state, code]);
  // Their seat was freed while they were away. Once only, or two broken answers would go around forever.
  const goBack = link.state === 'gone' && !link.told && !returned ? partyLink : undefined;
  useEffect(() => {
    if (!goBack) return;
    const go = () => {
      if (document.visibilityState !== 'visible') return;
      returning = true;
      navigate(goBack, { replace: true });
    };
    go();
    document.addEventListener('visibilitychange', go);
    return () => document.removeEventListener('visibilitychange', go);
  }, [goBack, navigate]);

  const round = game?.view.round ?? 0;
  const saved = game?.arrangement;
  const keep = useMemo(
    () => (you === null ? undefined : { saved, save: (a: NonNullable<typeof saved>) => arrange(round, a) }),
    [you, saved, round, arrange],
  );

  // Back at once when the owner of the seat signs in, in this tab or another.
  const shut = useRef(false);
  shut.current = link.state === 'refused' || link.state === 'signed_out';
  const mine = !!account && account.id === owner;
  useEffect(() => {
    if (mine && owner && you !== null && room?.review && room.last_replay_ref && !room.players[you]?.forfeited) {
      void recordReview(client, owner, room.last_replay_ref, you, room.review);
    }
  }, [mine, owner, client, room, you]);
  useEffect(() => {
    if (mine && shut.current) reconnect();
  }, [mine, reconnect]);

  if (link.state === 'gone' && !goBack) {
    return (
      <Message title="You are not at this table">
        <p role="alert">{link.reason}</p>
        <div className="flex gap-2">
          <Button asChild>
            <Link to="/online">Other tables</Link>
          </Button>
          <Button variant="outline" onClick={() => (partyLink ? navigate(partyLink, { replace: true }) : onLost())}>
            Try to join again
          </Button>
        </div>
      </Message>
    );
  }
  if (link.state === 'signed_out') {
    return (
      <Message title="Sign in to get back to your seat">
        <p role="alert">It belongs to your account and is kept for you.</p>
        <div className="flex flex-wrap gap-2">
          {client && (
            <Button asChild>
              <a href={client.loginUrl()}>Sign in</a>
            </Button>
          )}
          <Button variant="outline" onClick={onLost}>
            Join without it
          </Button>
        </div>
      </Message>
    );
  }
  if (link.state === 'refused') {
    return (
      <Message title="This seat is not yours to open" account>
        <p role="alert">
          {mine ? 'Your account was not accepted.' : 'This seat belongs to another account. Sign in with that one to get back to it.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={reconnect}>Try again</Button>
          <Button variant="outline" onClick={onLost}>
            Join without it
          </Button>
        </div>
      </Message>
    );
  }
  if (link.state === 'replaced') {
    return (
      <Message title="This table is open somewhere else">
        <p role="alert">You opened it in another tab or on another device. Only one can play at a time.</p>
        <Button onClick={reconnect}>Play here instead</Button>
      </Message>
    );
  }
  const unsure = link.state === 'reconnecting' && link.account;
  if (!room) {
    return (
      <Message title={`Table ${code}`}>
        <p role="status">
          {unsure
            ? 'Your account cannot be checked right now, and your seat belongs to it. Trying again…'
            : unreachable || link.state === 'reconnecting'
              ? 'The server cannot be reached. Trying again…'
              : 'Taking you to the table…'}
        </p>
      </Message>
    );
  }
  const offline =
    link.state !== 'open' &&
    (unsure ? 'Your account cannot be checked right now. Trying again…' : 'You are offline. Reconnecting…');
  const lobbyNotice = (
    <Notices
      notes={[offline, updating && 'The server is updating. One moment…', problem]}
    />
  );
  if (room.phase === 'lobby' || !game) {
    return (
      <Page>
        <div className="space-y-4">
          {lobbyNotice}
          <Lobby room={room} you={you} send={send} />
        </div>
      </Page>
    );
  }

  const { view } = game;
  const playing = isPlaying(view);
  const seat = you === null ? null : room.players[you];
  const current = room.players[view.current_player];
  const gone = playing && view.current_player !== you && current.player_type.kind === 'Human' && !current.connected;
  const host = you !== null && you === room.creator;
  const people = room.players.flatMap((p) => (p.player_type.kind === 'Human' && !p.forfeited ? [p.slot] : []));
  const asked = you !== null && !!view.what_ifs?.some((w) => w.player === you) && people.includes(you);
  const whatIf = asked && <WhatIfButton view={view} people={people} me={you} instant={settings.speed === 'instant'} />;
  return (
    <main className="flex min-h-[calc(100dvh-var(--bars))] flex-col bg-felt pt-(--inset-top) pb-[max(0px,var(--inset-bottom)-var(--bars))]">
      <h1 className="sr-only">Five Crowns, table {code}</h1>
      <Board
        key={you ?? 'watching'}
        view={view}
        settings={{ ...settings, hints: settings.hints && room.hints }}
        act={act}
        problem={problem}
        fill
        dealt
        keep={keep}
        watching={seat?.forfeited}
        bots={room.players.map(botIn)}
        seatNotes={room.players.map((p) =>
          p.forfeited ? 'Left' : p.away ? 'Away' : p.player_type.kind === 'Human' && !p.connected ? 'Offline' : null,
        )}
        status={playing && <Clock deadline={game.deadline} mine={view.current_player === you} />}
        notice={
          <Notices
            notes={[
              offline,
              updating && 'The server is updating. Your move goes through in a moment.',
              you === null && 'You are watching. Everyone’s hand stays hidden.',
              !!seat?.forfeited && 'You were away too long, so a bot plays your seat for the rest of this game.',
              gone &&
                !current.forfeited &&
                (current.away
                  ? `A bot is playing for ${current.name} until they return.`
                  : `${current.name} lost their connection. A bot steps in if they do not return.`),
            ]}
          />
        }
        noHand={<p className="py-6 text-center text-sm text-felt-foreground">{current.name} is playing.</p>}
        between={
          <Between room={room} you={you} game={game} onReady={() => send({ type: 'Ready', round: view.round })} whatIf={whatIf} />
        }
        ending={
          <div className="flex flex-wrap items-center gap-2 pb-2">
            {host && (
              <Button size="lg" className={GOLD} onClick={() => send({ type: 'ReturnToLobby' })}>
                Play again
              </Button>
            )}
            {whatIf}
            {room.review && you !== null && <GameReview names={[room.players[you].name]} source={room.review} />}
            {room.last_replay_ref && (
              <Button size="lg" variant="secondary" asChild>
                <Link to={`/replay/${room.last_replay_ref}`}>Watch the replay</Link>
              </Button>
            )}
            {room.last_replay_ref && you !== null && (
              <ShareReplay id={room.last_replay_ref} size="lg" variant="secondary" />
            )}
            <Button size="lg" variant="secondary" asChild>
              <Link to="/online">Leave the table</Link>
            </Button>
            {!host && !room.queue && (
              <p className="basis-full text-sm text-felt-foreground">
                {room.players[room.creator]?.name} can deal another game. Stay here to join it.
              </p>
            )}
          </div>
        }
        options={
          <div className="space-y-5">
            <GameOptions settings={settings} update={update} online={room.hints ? 'hints' : 'no-hints'} />
            <div className="space-y-3 border-t pt-4">
              <p className="text-sm text-muted-foreground">
                Table {code}, {ruleSet(room.rules).name}
                {room.ledger === 'rated' ? ', rated' : ''}.{' '}
                {you === null
                  ? ''
                  : room.ledger === 'rated'
                    ? 'If you leave, a bot takes your seat for good.'
                    : 'If you leave, a bot plays for you until you return.'}
              </p>
              <Button asChild variant="outline">
                <Link to="/online">Leave the game</Link>
              </Button>
            </div>
          </div>
        }
      />
    </main>
  );
}

export default function RoomRoute() {
  const code = (useParams().code ?? '').toUpperCase();
  return <Table key={code} code={code} />;
}

/** The seat of whoever is signed in, if this browser holds a different one at this table. */
function useOtherSeat(code: string, held: HeldSeat | null): string | null {
  const { account, ask } = useAccount();
  const id = account?.id;
  const [found, setFound] = useState<{ id: string; session: string } | null>(null);
  const foreign = held !== null && id !== undefined && held.account !== id;
  useEffect(() => {
    if (!foreign) return;
    let current = true;
    // Without an answer they go on with the seat they hold.
    seatOf(ask, code).then((session) => current && session && setFound({ id, session }), () => {});
    return () => {
      current = false;
    };
  }, [code, foreign, id, ask]);
  return foreign && found?.id === id ? found.session : null;
}

function Table({ code }: { code: string }) {
  const { account } = useAccount();
  const id = account?.id ?? null;
  const [held, setHeld] = useState(() => heldSeat(code));
  const [kept, setKept] = useState(false);
  const other = useOtherSeat(code, held);
  const look = useCallback(() => setHeld(heldSeat(code)), [code]);
  const change = useCallback(() => {
    if (!other) return;
    holdRoom(code, other, id);
    look();
  }, [other, code, id, look]);
  // The seat of another account is no use to them, and that account can always get it back.
  const useless = other !== null && !!held?.account;
  useEffect(() => {
    if (useless) change();
  }, [useless, change]);

  if (!held) return <Join code={code} onSeat={look} />;
  if (other && !held.account && !kept) {
    return (
      <Message title="Which seat do you want?">
        <p>
          Your account has a seat at this table. This browser has another one, taken without an account. If you change
          seats, the other one is given up here.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={change}>Play as {account?.name}</Button>
          <Button variant="outline" onClick={() => setKept(true)}>
            Keep the other seat
          </Button>
        </div>
      </Message>
    );
  }
  return <Seated key={held.session} code={code} held={held} onLost={() => setHeld(null)} />;
}
