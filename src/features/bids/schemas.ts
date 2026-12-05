import { z } from "zod";

export const placeBidSchema = z.object({
  auctionId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  maxProxyAmount: z.coerce.number().positive().nullable().optional(),
});

export const toggleWatchlistSchema = z.object({
  auctionId: z.string().uuid(),
});
