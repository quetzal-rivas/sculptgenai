'use server';
import { config } from 'dotenv';
config();

import '@/ai/flows/generate-scad-code-from-prompt.ts';
import '@/ai/flows/refine-scad-code-from-image.ts';
