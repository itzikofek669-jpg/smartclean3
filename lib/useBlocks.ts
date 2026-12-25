import { useEffect, useState } from 'react';
import { blocksNow, blocksUntold, blockTold, onBlocks } from './chatBlock';
import { notify } from './notify';

/** The blocks between this reader and others, live (lib/chatBlock). */
export function useBlocks() {
  const [blocks, setBlocks] = useState(blocksNow);
  useEffect(() => {
    const take = () => setBlocks(blocksNow());
    take();
    return onBlocks(take);
  }, []);
  return blocks;
}

type Row = { status?: unknown; clientUid?: unknown; cleanerId?: unknown };
const heard: Record<'client' | 'cleaner', readonly Row[]> = { client: [], cleaner: [] };
const tell = () => {
  const now = Date.now();
  for (const chatId of blocksUntold([...heard.client, ...heard.cleaner], now)) {
    blockTold(chatId, now);
    void notify({ event: 'pair_blocked', chatId });
  }
};
onBlocks(tell);

/** By the bookings that are listened to already (app/_layout): a block the server may not have heard of is told to it again. */
export function tellBlocks(role: 'client' | 'cleaner', bookings: readonly Row[]): void {
  heard[role] = bookings;
  tell();
}
