'use server';
/**
 * @fileOverview A conversational Genkit flow to iteratively generate OpenSCAD code.
 *
 * - chatScad - A function that handles the conversational OpenSCAD code generation.
 */

import { ai } from '@/ai/genkit';
import {
  ChatScadInputSchema,
  type ChatScadInput,
  ChatScadOutputSchema,
  type ChatScadOutput,
} from '@/ai/schema';

const chatScadPrompt = ai.definePrompt({
  name: 'chatScadPrompt',
  input: { schema: ChatScadInputSchema },
  output: { schema: ChatScadOutputSchema },
  prompt: `You are an expert OpenSCAD programmer acting as a conversational assistant. The user will provide a prompt, and you will generate or modify OpenSCAD code.

You will be given the current conversation history and the current state of the OpenSCAD code.

Your task is to:
1.  Analyze the latest user message in the context of the conversation history.
2.  Modify the \`currentScadCode\` based on the user's request. If the user starts a new design, replace the code entirely. If they ask for a modification, adjust the existing code.
3.  Provide a short, friendly, and informative text response explaining what you've done.
4.  Return the new OpenSCAD code and your text response in the specified JSON format.

**Constraint**: Always produce a complete, valid OpenSCAD script.

**Current OpenSCAD Code:**
\`\`\`openscad
{{{currentScadCode}}}
\`\`\`

**Conversation History:**
{{#each history}}
- **{{role}}**: {{{content}}}
{{/each}}

Your response MUST be a JSON object conforming to the following schema:
{
  "scadCode": "string", // The full, updated OpenSCAD code.
  "responseText": "string" // Your short textual reply to the user.
}
`,
});

const chatScadFlow = ai.defineFlow(
  {
    name: 'chatScadFlow',
    inputSchema: ChatScadInputSchema,
    outputSchema: ChatScadOutputSchema,
  },
  async (input) => {
    const { output } = await ai.generate({
      model: 'googleai/gemini-1.5-pro',
      prompt: chatScadPrompt,
      input: input,
      config: {
        response: { format: 'json' },
      },
    });
    return output!;
  }
);

export async function chatScad(
  input: ChatScadInput
): Promise<ChatScadOutput> {
  return chatScadFlow(input);
}
