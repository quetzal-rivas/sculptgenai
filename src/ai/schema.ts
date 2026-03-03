'use client';

import { z } from 'zod';

export const ChatMessageSchema = z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatScadInputSchema = z.object({
  history: z.array(ChatMessageSchema).describe('The conversation history.'),
  currentScadCode: z.string().describe('The current OpenSCAD code to be modified.'),
});
export type ChatScadInput = z.infer<typeof ChatScadInputSchema>;

export const ScadCodeSchema = z.object({
  scadCode: z.string().describe('The generated or modified OpenSCAD code.'),
});

export const ChatScadOutputSchema = ScadCodeSchema.extend({
  responseText: z.string().describe('The AI assistant\'s textual response to the user.'),
});
export type ChatScadOutput = z.infer<typeof ChatScadOutputSchema>;
