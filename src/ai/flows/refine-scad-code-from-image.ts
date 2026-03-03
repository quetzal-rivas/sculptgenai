'use server';
/**
 * @fileOverview A Genkit flow to refine OpenSCAD code based on an annotated image and a user comment.
 *
 * - refineScadCode - A function that handles the OpenSCAD code refinement process.
 * - RefineScadCodeInput - The input type for the refineScadCode function.
 * - RefineScadCodeOutput - The return type for the refineScadCode function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const RefineScadCodeInputSchema = z.object({
  baseScadCode: z.string().describe('The original OpenSCAD code.'),
  userComment: z.string().describe("The user's instructions for what to change."),
  annotatedImage: z.string().describe("A data URI of an image showing the model with user's annotations on it. The format must be 'data:<mimetype>;base64,<encoded_data>'."),
});
export type RefineScadCodeInput = z.infer<typeof RefineScadCodeInputSchema>;

const RefineScadCodeOutputSchema = z.object({
  scadCode: z.string().describe('The modified OpenSCAD code.'),
});
export type RefineScadCodeOutput = z.infer<typeof RefineScadCodeOutputSchema>;


const refineScadPrompt = ai.definePrompt({
    name: 'refineScadPrompt',
    input: { schema: RefineScadCodeInputSchema },
    output: { schema: RefineScadCodeOutputSchema },
    prompt: `You are an expert OpenSCAD programmer. Your task is to modify an existing OpenSCAD script based on an annotated image and a user's comment.
The user has provided an image of the 3D model with red lines drawn on it to indicate the area of change.
You will receive the original OpenSCAD code, the user's text description of the desired change, and the annotated image.

- Analyze the user's comment.
- Analyze the red annotations on the image to understand the location and context of the requested change.
- Modify the original OpenSCAD script to implement the change.
- Ensure the new script is complete, functional, and well-structured.

Original Code:
\`\`\`openscad
{{{baseScadCode}}}
\`\`\`

User's Comment:
"{{{userComment}}}"

Your response MUST be a JSON object conforming to the output schema.

Annotated Image:
{{media url=annotatedImage}}`,
});

const refineScadCodeFlow = ai.defineFlow(
  {
    name: 'refineScadCodeFlow',
    inputSchema: RefineScadCodeInputSchema,
    outputSchema: RefineScadCodeOutputSchema,
  },
  async function* (input) {
    const { stream, response } = ai.generateStream({
      model: 'googleai/gemini-1.5-pro',
      prompt: refineScadPrompt,
      input: input,
      output: {schema: RefineScadCodeOutputSchema}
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


export async function* refineScadCode(
  input: RefineScadCodeInput
): AsyncGenerator<RefineScadCodeOutput, RefineScadCodeOutput, unknown> {
  yield* refineScadCodeFlow(input);
}
