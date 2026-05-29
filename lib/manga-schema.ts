import { z } from 'zod';

export const MangaPageSchema = z.object({
  page: z.number(),
  text_elements: z.array(
    z.object({
      type: z.enum(['dialog', 'thought', 'narration', 'sfx']),
      content: z.string(),
      speaker_id: z.string(),
      visual_anchor: z.string(),
      speaker_confidence: z.number().min(0).max(1),
    })
  ),
  characters: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
      emotion: z.string(),
      action: z.string(),
      gender: z.enum(['male', 'female', 'unknown']),
      time_period: z.enum(['childhood', 'teen', 'adult', 'elderly', 'flashback', 'unknown']).optional(),
      identity: z.string().optional(),
      is_new: z.boolean(),
      is_update: z.boolean(),
    })
  ),
  new_character_request: z.object({
    trigger: z.boolean(),
    updates: z.array(z.any()),
    creates: z.array(z.any()),
  }),
  timeline: z.object({
    type: z.enum(['normal', 'flashback', 'parallel', 'stream']),
    evidence: z.string(),
    confidence: z.number().min(0).max(1),
  }),
  event_summary: z.string(),
  emotional_tone: z.string(),
  relationships: z.array(
    z.object({
      from: z.string(),
      type: z.string(),
      to: z.string(),
    })
  ).optional(),
});

export type MangaPage = z.infer<typeof MangaPageSchema>;