'use client';

import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { ScrollArea } from './ui/scroll-area';

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function CodeEditor({ value, onChange, className }: CodeEditorProps) {
  return (
    <div className="relative flex-1 w-full h-full">
        <ScrollArea className="absolute inset-0">
            <Textarea
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder="// OpenSCAD code will be generated here..."
                className={cn(
                'w-full h-full font-code text-sm bg-background border-0 rounded-none focus-visible:ring-0 focus-visible:ring-offset-0 resize-none',
                className
                )}
            />
        </ScrollArea>
    </div>
  );
}
