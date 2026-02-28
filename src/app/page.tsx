'use client';

import { useState } from 'react';
import { Header } from '@/components/header';
import { PromptForm } from '@/components/prompt-form';
import { CodeEditor } from '@/components/code-editor';
import { Button } from '@/components/ui/button';
import { generateScadCodeFromPrompt } from '@/ai/flows/generate-scad-code-from-prompt';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Bot, Code, Download, FilePlus, Folder, Image, Save, Settings, Share2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';
import { useFirebase, useUser } from '@/firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

const Viewer3D = dynamic(() => import('@/components/viewer-3d').then(mod => mod.Viewer3D), {
  ssr: false,
  loading: () => <Skeleton className="w-full h-full" />
});

const defaultScadCode = `/*
  Welcome to SculptGen AI!
  
  Describe a 3D object in the prompt box
  on the left, and watch the OpenSCAD
  code and 3D preview generate in
  real-time.

  Example: "a 20mm cube with a 5mm
  hole through the center"
*/

rotate([0, 0, 30])
  cube(15, center=true);
`;

export default function Home() {
  const [scadCode, setScadCode] = useState<string>(defaultScadCode);
  const [prompt, setPrompt] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const { toast } = useToast();
  const [viewerKey, setViewerKey] = useState(0);

  const { user } = useUser();
  const { firestore } = useFirebase();

  const handlePromptSubmit = async (submittedPrompt: string) => {
    setPrompt(submittedPrompt);
    setIsGenerating(true);
    setScadCode('// Generating code from prompt...');

    try {
      const stream = generateScadCodeFromPrompt({ description: submittedPrompt });
      let finalCode = '';
      for await (const chunk of stream) {
        if(chunk.scadCode) {
            setScadCode(chunk.scadCode);
            finalCode = chunk.scadCode;
        }
      }
      setScadCode(finalCode);
    } catch (error) {
      console.error('Error generating SCAD code:', error);
      toast({
        variant: 'destructive',
        title: 'Generation Error',
        description: 'Failed to generate SCAD code. Please try again.',
      });
      setScadCode('// An error occurred. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };
  
  const handleExportSTL = () => {
    setViewerKey(prev => prev + 1); // Remounts viewer to trigger export
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('export-stl'));
    }, 100);
  };

  const handleExportPNG = () => {
    window.dispatchEvent(new CustomEvent('export-png'));
  };

  const handleSaveProject = async () => {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Authentication Required',
        description: 'You must be logged in to save a project.',
      });
      return;
    }

    try {
      // For the purpose of this demo, we'll use a fixed document ID.
      // In a real app, you would generate a unique ID for each new project.
      const projectRef = doc(firestore, 'projects', 'current_design');
      await setDoc(projectRef, {
        userId: user.uid,
        scadCode: scadCode,
        prompt: prompt,
        updatedAt: serverTimestamp(),
      });
      toast({
        title: 'Project Saved!',
        description: 'Your design has been saved to the cloud.',
      });
    } catch (error) {
      console.error('Error saving project:', error);
      toast({
        variant: 'destructive',
        title: 'Save Error',
        description: 'Failed to save project. Please try again.',
      });
    }
  };


  return (
    <div className="flex h-screen flex-col bg-background text-foreground font-body">
      <Header />
      <div className="flex flex-1 overflow-hidden">
        <aside className="w-[350px] flex-shrink-0 border-r border-border bg-card flex flex-col">
          <div className="p-4 border-b border-border">
            <h2 className="text-lg font-headline font-semibold flex items-center gap-2">
              <Bot size={20} />
              AI Controls
            </h2>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-4">
              <PromptForm
                onSubmit={handlePromptSubmit}
                isGenerating={isGenerating}
                prompt={prompt}
                setPrompt={setPrompt}
              />
            </div>
          </ScrollArea>
           <div className="p-4 border-t border-border space-y-4">
              <div>
                <h3 className="text-base font-headline font-medium mb-2 flex items-center gap-2"><Download size={18}/> Export</h3>
                 <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" onClick={handleExportSTL}>
                        <Download size={16} className="mr-2" />
                        STL
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleExportPNG}>
                        <Image size={16} className="mr-2" />
                        PNG
                    </Button>
                </div>
              </div>
               <div>
                <h3 className="text-base font-headline font-medium mb-2 flex items-center gap-2"><Settings size={18} /> Project</h3>
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm"><FilePlus size={16} className="mr-2" /> New</Button>
                    <Button variant="outline" size="sm" onClick={handleSaveProject}><Save size={16} className="mr-2" /> Save</Button>
                    <Button variant="outline" size="sm"><Folder size={16} className="mr-2" /> Projects</Button>
                    <Button variant="outline" size="sm"><Share2 size={16} className="mr-2" /> Share</Button>
                </div>
              </div>
           </div>
        </aside>
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-px bg-border">
          <div className="bg-background flex flex-col h-full overflow-hidden">
            <div className="p-3 border-b border-border flex-shrink-0">
              <h2 className="text-base font-headline font-semibold flex items-center gap-2">
                <Code size={18} />
                OpenSCAD Code
              </h2>
            </div>
            <CodeEditor
              value={scadCode}
              onChange={setScadCode}
            />
          </div>
          <div className="bg-background flex flex-col h-full overflow-hidden">
             <div className="p-3 border-b border-border flex-shrink-0">
               <h2 className="text-base font-headline font-semibold">3D Preview</h2>
            </div>
            <Viewer3D key={viewerKey} scadCode={scadCode} />
          </div>
        </main>
      </div>
    </div>
  );
}
