'use client';

import { useState, useRef, useEffect } from 'react';
import { Header } from '@/components/header';
import { Button } from '@/components/ui/button';
import { chatScad } from '@/ai/flows/chat-scad-flow';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Bot, User, Send, Loader2, Wand2, ChevronLeft, ChevronRight, Sun, Moon, MessageSquare, Code } from 'lucide-react';
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';
import { useFirebase, useUser } from '@/firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import type { Viewer3DRef } from '@/components/viewer-3d';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/ai/schema';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CodeEditor } from '@/components/code-editor';


const Viewer3D = dynamic(() => import('@/components/viewer-3d').then(mod => mod.Viewer3D), {
  ssr: false,
  loading: () => <Skeleton className="w-full h-full" />
});

const defaultScadCode = `/*
  Welcome to SculptGen AI!
  
  Start by describing a 3D object in the
  chat box below. You can then ask for
  modifications.

  Example: "Create a 20mm cube."
  Then: "Now, put a 5mm hole through it."
*/

rotate([0, 0, 30])
  cube(15, center=true);
`;

export default function Home() {
  const [scadCode, setScadCode] = useState<string>(defaultScadCode);
  const [currentMessage, setCurrentMessage] = useState<string>('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content: "Hi! I'm SculptGen AI. Describe a 3D object you'd like to create.",
    },
  ]);
  const [isGenerating, setIsGenerating] = useState(false);
  const { toast } = useToast();
  const [isPanelVisible, setIsPanelVisible] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');

  const { user } = useUser();
  const { firestore } = useFirebase();

  const viewerRef = useRef<Viewer3DRef>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);


  useEffect(() => {
    // Scroll to the bottom of the chat history when it updates
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatHistory]);

  const handleSendMessage = async () => {
    if (!currentMessage.trim()) return;

    const newUserMessage: ChatMessage = { role: 'user', content: currentMessage };
    setChatHistory(prev => [...prev, newUserMessage]);
    setCurrentMessage('');
    setIsGenerating(true);

    try {
      const result = await chatScad({
        history: [...chatHistory, newUserMessage],
        currentScadCode: scadCode,
      });

      if (result.scadCode && result.responseText) {
        setScadCode(result.scadCode);
        const newAssistantMessage: ChatMessage = { role: 'assistant', content: result.responseText };
        setChatHistory(prev => [...prev, newAssistantMessage]);
      } else {
        throw new Error('Invalid response from AI.');
      }
    } catch (error) {
      console.error('Error in chat interaction:', error);
      const errorMessage: ChatMessage = {
        role: 'assistant',
        content: "Sorry, I encountered an error. Please try again.",
      };
      setChatHistory(prev => [...prev, errorMessage]);
      toast({
        variant: 'destructive',
        title: 'Interaction Error',
        description: 'Failed to get a response from the AI. Please try again.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex h-screen flex-col bg-background text-foreground font-body">
      <Header />
      <div className="flex flex-1 overflow-hidden">
        {isPanelVisible && (
          <aside className="w-[400px] flex-shrink-0 border-r border-border bg-card flex flex-col">
            <div className="p-4 border-b border-border flex items-center">
              <h2 className="text-lg font-headline font-semibold flex items-center gap-2">
                <Wand2 size={20} />
                AI Controls
              </h2>
            </div>
            
            <Tabs defaultValue="chat" className="flex-1 flex flex-col min-h-0">
                <TabsList className="flex-shrink-0 mx-4 mt-2 grid w-auto grid-cols-2">
                    <TabsTrigger value="chat">
                        <MessageSquare className="mr-2 h-4 w-4" />
                        Chat
                    </TabsTrigger>
                    <TabsTrigger value="code">
                        <Code className="mr-2 h-4 w-4" />
                        Code
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="chat" className="flex-1 flex flex-col min-h-0">
                    <ScrollArea className="flex-1" ref={chatContainerRef}>
                        <div className="p-4 space-y-4">
                          {chatHistory.map((message, index) => (
                            <div key={index} className={cn(
                              "flex items-start gap-3",
                              message.role === 'user' ? 'justify-end' : 'justify-start'
                            )}>
                              {message.role === 'assistant' && (
                                <div className="bg-primary/10 p-2 rounded-full">
                                  <Bot size={16} className="text-primary" />
                                </div>
                              )}
                              <div className={cn(
                                "p-3 rounded-lg max-w-sm",
                                message.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'
                              )}>
                                <p className="text-sm">{message.content}</p>
                              </div>
                              {message.role === 'user' && (
                                <div className="bg-muted p-2 rounded-full">
                                  <User size={16} className="text-foreground" />
                                </div>
                              )}
                            </div>
                          ))}
                          {isGenerating && (
                            <div className="flex items-start gap-3 justify-start">
                              <div className="bg-primary/10 p-2 rounded-full">
                                  <Bot size={16} className="text-primary" />
                                </div>
                                <div className="p-3 rounded-lg bg-muted flex items-center gap-2">
                                    <Loader2 size={16} className="animate-spin" />
                                    <p className="text-sm text-muted-foreground">Thinking...</p>
                                </div>
                            </div>
                          )}
                        </div>
                    </ScrollArea>
                </TabsContent>
                <TabsContent value="code" className="flex-1 min-h-0">
                    <CodeEditor
                        value={scadCode}
                        onChange={(newCode) => setScadCode(newCode)}
                    />
                </TabsContent>
            </Tabs>
            
            <div className="p-4 border-t border-border">
              <div className="relative">
                  <Textarea
                      placeholder="e.g., Make the base wider"
                      value={currentMessage}
                      onChange={(e) => setCurrentMessage(e.target.value)}
                      onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSendMessage();
                          }
                      }}
                      disabled={isGenerating}
                      className="pr-12 min-h-[50px] font-body"
                  />
                  <Button 
                      type="submit" 
                      size="icon" 
                      className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8"
                      onClick={handleSendMessage}
                      disabled={isGenerating || !currentMessage.trim()}
                  >
                      <Send size={16}/>
                  </Button>
              </div>
            </div>
          </aside>
        )}
        <main className="flex-1 grid grid-cols-1 relative">
           <Button
            variant="outline"
            size="icon"
            onClick={() => setIsPanelVisible(!isPanelVisible)}
            className="absolute top-1/2 -translate-y-1/2 z-10 h-24 w-6 rounded-l-none border-l-0"
            style={{left: 0}}
          >
            {isPanelVisible ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </Button>

          <div className="bg-background flex flex-col h-full overflow-hidden">
             <div className="p-3 border-b border-border flex-shrink-0 flex items-center justify-between">
               <h2 className="text-base font-headline font-semibold">3D Preview</h2>
               <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                <span className="sr-only">Toggle App Theme</span>
               </Button>
            </div>
            <Viewer3D ref={viewerRef} scadCode={scadCode} isDrawingEnabled={false} theme={theme} />
          </div>
        </main>
      </div>
    </div>
  );
}
