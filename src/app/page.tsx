'use client';

import { useState, useRef } from 'react';
import { Header } from '@/components/header';
import { PromptForm } from '@/components/prompt-form';
import { CodeEditor } from '@/components/code-editor';
import { Button } from '@/components/ui/button';
import { generateScadCodeFromPrompt } from '@/ai/flows/generate-scad-code-from-prompt';
import { refineScadCode } from '@/ai/flows/refine-scad-code-from-image';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Bot, Code, Download, FilePlus, Folder, Image, Save, Settings, Share2, Brush, X, Check, Loader2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';
import { useFirebase, useUser } from '@/firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import type { Viewer3DRef } from '@/components/viewer-3d';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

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

  const [isRefineMode, setIsRefineMode] = useState(false);
  const [isRefineDialogOpen, setIsRefineDialogOpen] = useState(false);
  const [refineComment, setRefineComment] = useState('');
  const viewerRef = useRef<Viewer3DRef>(null);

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

  const handleRefineSubmit = async () => {
    if (!viewerRef.current) return;
    
    const annotatedImage = viewerRef.current.getCombinedImage();
    if (!annotatedImage) {
        toast({
            variant: 'destructive',
            title: 'Refinement Error',
            description: 'Could not capture the annotated image.',
        });
        return;
    }

    setIsRefineDialogOpen(false);
    setIsGenerating(true);
    setIsRefineMode(false);
    setScadCode('// Refining model based on your drawing and comment...');

    try {
        const stream = refineScadCode({
            baseScadCode: scadCode,
            userComment: refineComment,
            annotatedImage: annotatedImage,
        });

        let finalCode = '';
        for await (const chunk of stream) {
            if (chunk.scadCode) {
                setScadCode(chunk.scadCode);
                finalCode = chunk.scadCode;
            }
        }
        setScadCode(finalCode);
    } catch (error) {
        console.error('Error refining SCAD code:', error);
        toast({
            variant: 'destructive',
            title: 'Refinement Error',
            description: 'Failed to refine SCAD code. Please try again.',
        });
        setScadCode('// An error occurred during refinement. Please try again.');
    } finally {
        setIsGenerating(false);
        setRefineComment('');
        viewerRef.current.clearDrawing();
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
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h2 className="text-lg font-headline font-semibold flex items-center gap-2">
              <Bot size={20} />
              AI Controls
            </h2>
             <Button variant={isRefineMode ? "default" : "outline"} size="sm" onClick={() => setIsRefineMode(!isRefineMode)} disabled={isGenerating}>
                  <Brush size={16} />
              </Button>
          </div>

          <ScrollArea className="flex-1">
            {isRefineMode ? (
                 <div className="p-4 text-center">
                    <h3 className="font-semibold text-lg mb-2">Refine Mode</h3>
                    <p className="text-sm text-muted-foreground mb-4">Draw on the 3D preview to highlight the area you want to change.</p>
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" onClick={() => viewerRef.current?.clearDrawing()}>
                            <X className="mr-2 h-4 w-4"/> Clear
                        </Button>
                        <Button onClick={() => setIsRefineDialogOpen(true)}>
                            <Check className="mr-2 h-4 w-4"/> Continue
                        </Button>
                    </div>
                 </div>
            ) : (
                <div className="p-4">
                <PromptForm
                    onSubmit={handlePromptSubmit}
                    isGenerating={isGenerating}
                    prompt={prompt}
                    setPrompt={setPrompt}
                />
                </div>
            )}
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
            <Viewer3D key={viewerKey} ref={viewerRef} scadCode={scadCode} isDrawingEnabled={isRefineMode} />
          </div>
        </main>
      </div>
      <Dialog open={isRefineDialogOpen} onOpenChange={setIsRefineDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Describe Your Changes</DialogTitle>
            <DialogDescription>
              Explain what you want to change about the area you highlighted.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="refine-comment">Your Comment</Label>
              <Textarea
                id="refine-comment"
                placeholder="e.g., 'Make this part taller' or 'Add a hole here.'"
                value={refineComment}
                onChange={(e) => setRefineComment(e.target.value)}
                className="min-h-[100px]"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" onClick={handleRefineSubmit} disabled={isGenerating}>
              {isGenerating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit Refinement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
