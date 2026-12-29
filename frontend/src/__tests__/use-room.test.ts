import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { RoomState } from '@/lib/server';
import { useRoom } from '@/lib/use-room';
import type { GameView } from '@/types';

class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: Record<string, unknown>[] = [];
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: (e: { code: number }) => void;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(text: string) {
    this.sent.push(JSON.parse(text));
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  say(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop(code: number) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

const room = { phase: 'in_game' } as RoomState;
const view = (round: number) => ({ round, viewer: 0 }) as GameView;
const token = async () => null;
const last = () => FakeSocket.all.at(-1)!;

async function connected() {
  const hook = renderHook(() => useRoom('ABCD', 'secret-session', token, true));
  await act(async () => {});
  act(() => {
    last().open();
    last().say({ type: 'RoomState', you: 0, state: room });
    last().say({ type: 'GameState', state: view(0), seq: 4, ready: [], arrangement: { groups: [], loose: ['5H'] } });
  });
  return hook;
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('the session goes in the first message, never in the address', async () => {
  await connected();
  expect(last().url).not.toContain('secret-session');
  expect(last().sent[0]).toEqual({ type: 'Hello', session: 'secret-session' });
});

test('a double tap sends one move', async () => {
  const { result } = await connected();
  act(() => {
    result.current.act({ type: 'draw_from_deck' });
    result.current.act({ type: 'draw_from_deck' });
  });
  const moves = last().sent.filter((m) => m.type === 'Action');
  expect(moves).toEqual([{ type: 'Action', seq: 4, action: { type: 'draw_from_deck' } }]);
});

test('a move is sent again when the server was paused', async () => {
  const { result } = await connected();
  act(() => result.current.act({ type: 'draw_from_deck' }));
  act(() => last().say({ type: 'Paused', retry_after_ms: 1000 }));
  expect(result.current.updating).toBe(true);
  act(() => vi.advanceTimersByTime(1000));
  expect(last().sent.filter((m) => m.type === 'Action')).toHaveLength(2);
});

test('it reconnects after a drop, and an arrangement does not outlive its round', async () => {
  const { result } = await connected();
  act(() => last().drop(1006));
  expect(result.current.link.state).toBe('reconnecting');
  await act(() => vi.advanceTimersByTimeAsync(600));
  expect(FakeSocket.all).toHaveLength(2);
  act(() => {
    last().open();
    last().say({ type: 'RoomState', you: 0, state: room });
    last().say({ type: 'GameState', state: view(0), seq: 5, ready: [] });
  });
  expect(result.current.link.state).toBe('open');
  expect(result.current.game?.arrangement?.loose).toEqual(['5H']);
  act(() => last().say({ type: 'GameState', state: view(1), seq: 9, ready: [] }));
  expect(result.current.game?.arrangement).toBeUndefined();
});

test('a move cut off by a dropped connection is sent again, unless it was played', async () => {
  const { result } = await connected();
  act(() => result.current.act({ type: 'draw_from_deck' }));
  for (const [seq, moves] of [
    [4, 1],
    [5, 0],
  ]) {
    act(() => last().drop(1006));
    await act(() => vi.advanceTimersByTimeAsync(600));
    act(() => {
      last().open();
      last().say({ type: 'RoomState', you: 0, state: room });
      last().say({ type: 'GameState', state: view(0), seq, ready: [] });
    });
    expect(last().sent.filter((m) => m.type === 'Action')).toHaveLength(moves);
  }
});

test.each([
  [4404, 'gone'],
  [4409, 'replaced'],
  [4401, 'refused'],
])('close code %i ends in "%s" and stays there', async (code, state) => {
  const { result } = await connected();
  act(() => last().drop(code));
  expect(result.current.link.state).toBe(state);
  act(() => {
    window.dispatchEvent(new Event('online'));
  });
  await act(() => vi.advanceTimersByTimeAsync(120_000));
  expect(FakeSocket.all).toHaveLength(1);
});

test('a silent connection is replaced', async () => {
  await connected();
  await act(() => vi.advanceTimersByTimeAsync(20_000));
  expect(last().sent.at(-1)).toEqual({ type: 'Ping' });
  await act(() => vi.advanceTimersByTimeAsync(8000 + 600));
  expect(FakeSocket.all).toHaveLength(2);
});
