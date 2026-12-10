/* Briefing decisions: the contract between the page and /api/heat/decisions. A decision is keyed by the plan date
   and the job, so approving today's change never carries over to the same job tomorrow. */
import { z } from 'zod';

export const DECISIONS = ['yes', 'no'] as const;
export type Decision = (typeof DECISIONS)[number];
export const DECISIONS_API = '/api/heat/decisions';

const KEY = /^\d{4}-\d{2}-\d{2}\|[A-Za-z0-9-]{1,40}$/;
export const decisionKey = (planDate: string, ref: string): string => `${planDate}|${ref}`;

export const decisionInput = z.object({ id: z.string().regex(KEY, 'Decision id must be YYYY-MM-DD|JOB-REF'), decision: z.enum(DECISIONS) });
export type DecisionInput = z.infer<typeof decisionInput>;

export const decisionRecord = z.object({ decision: z.enum(DECISIONS), at: z.string() });
export type DecisionRecord = z.infer<typeof decisionRecord>;

export const decisionList = z.object({
  decisions: z.record(z.string(), decisionRecord),
  /** False when the server keeps decisions in memory only (read-only hosting). */
  persistent: z.boolean(),
});
export type DecisionList = z.infer<typeof decisionList>;
