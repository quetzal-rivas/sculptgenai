'use server';
/**
 * @fileOverview A Genkit flow to generate OpenSCAD code from a natural language prompt.
 *
 * - generateScadCodeFromPrompt - A function that handles the OpenSCAD code generation process.
 * - GenerateScadCodeFromPromptInput - The input type for the generateScadCodeFromPrompt function.
 * - GenerateScadCodeFromPromptOutput - The return type for the generateScadCodeFromPrompt function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const GenerateScadCodeFromPromptInputSchema = z.object({
  description: z.string().describe('A natural language description of the 3D object to be generated in OpenSCAD.'),
});
export type GenerateScadCodeFromPromptInput = z.infer<typeof GenerateScadCodeFromPromptInputSchema>;

const GenerateScadCodeFromPromptOutputSchema = z.object({
  scadCode: z.string().describe('The generated OpenSCAD code.'),
});
export type GenerateScadCodeFromPromptOutput = z.infer<typeof GenerateScadCodeFromPromptOutputSchema>;

const generateScadPrompt = ai.definePrompt({
  name: 'generateScadPrompt',
  input: { schema: GenerateScadCodeFromPromptInputSchema },
  output: { schema: GenerateScadCodeFromPromptOutputSchema },
  prompt: `You are an expert OpenSCAD programmer. Your task is to generate clean, functional, and well-structured OpenSCAD code based on a natural language description.
Your response MUST be a JSON object conforming to the following schema:
{
  "scadCode": "string" // The generated OpenSCAD code, as a single string. Do not include markdown formatting or extra text.
}

Example:
User description: A simple cube of size 10.
AI response:
{"scadCode": "cube(10);"}

User description: A sphere with a radius of 5 units.
AI response:
{"scadCode": "sphere(r=5);"}

User description: A cylinder with height 20 and radius 5.
AI response:
{"scadCode": "cylinder(h=20, r=5);"}

User description: A 10x10x10 cube with a 3mm radius hole through its center along the Z-axis.
AI response:
{"scadCode": "difference() {\\n  cube(10);\\n  translate([5, 5, 0]) {\\n    cylinder(h=10, r=3, center=true);\\n  }\\n}"}

Now, generate the OpenSCAD code for the following description:

Description: {{{description}}}`,
});

const generateScadCodeFromPromptFlow = ai.defineFlow(
  {
    name: 'generateScadCodeFromPromptFlow',
    inputSchema: GenerateScadCodeFromPromptInputSchema,
    outputSchema: GenerateScadCodeFromPromptOutputSchema,
  },
  async function* (input) {
    const { stream, response } = ai.generateStream({
      model: 'googleai/gemini-1.5-flash',
      prompt: generateScadPrompt,
      input: input,
      output: {schema: GenerateScadCodeFromPromptOutputSchema}
    });

    let fullScadCode = '';
    for await (const chunk of stream) {
      if (chunk.output && chunk.output.scadCode !== undefined) {
        fullScadCode += chunk.output.scadCode;
        yield { scadCode: fullScadCode };
      }
    }
    await response;
    return { scadCode: fullScadCode };
  }
);

export async function* generateScadCodeFromPrompt(
  input: GenerateScadCodeFromPromptInput
): AsyncGenerator<GenerateScadCodeFromPromptOutput, GenerateScadCodeFromPromptOutput, unknown> {
  yield* generateScadCodeFromPromptFlow(input);
}
