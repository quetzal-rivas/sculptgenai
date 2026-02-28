'use client';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Wand2 } from 'lucide-react';

interface PromptFormProps {
  prompt: string;
  setPrompt: (prompt: string) => void;
  onSubmit: (prompt: string) => void;
  isGenerating: boolean;
}

export function PromptForm({ prompt, setPrompt, onSubmit, isGenerating }: PromptFormProps) {
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit(prompt);
  };

  return (
    <form onSubmit={handleSubmit} className="grid w-full items-start gap-4">
      <div className="grid gap-2">
        <Label htmlFor="prompt">Describe your 3D model</Label>
        <Textarea
          id="prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g., A chess pawn with a wide base"
          className="min-h-[120px] font-body"
          required
        />
      </div>
      <Button type="submit" disabled={isGenerating} className="w-full bg-primary hover:bg-primary/90">
        {isGenerating ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Wand2 className="mr-2 h-4 w-4" />
        )}
        Generate
      </Button>
    </form>
  );
}
