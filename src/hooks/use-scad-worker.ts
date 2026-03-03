'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

export function useScadWorker() {
  const [worker, setWorker] = useState<Worker | null>(null);
  const [stl, setStl] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  
  const blobPromiseResolveRef = useRef<((blob: Blob) => void) | null>(null);


  useEffect(() => {
    // This script is run in a separate thread as a Web Worker.
    const workerScript = `
      let scadEngine;
      let isReady = false;
      
      // This promise resolves when the engine is ready.
      // Messages received before it's ready will wait for this promise.
      const readyPromise = new Promise((resolve) => {
        self.Module = {
          locateFile: (path) => {
            if (path.endsWith('.wasm')) {
              // Provide the absolute path to the .wasm file.
              return '${window.location.origin}/openscad.wasm';
            }
            return path;
          },
          onRuntimeInitialized: async () => {
            try {
              if (typeof openscad !== 'function') {
                 self.postMessage({
                    error: "OpenSCAD initializer ('openscad' function) not found after runtime initialization. The script may be corrupt or of an incompatible version.",
                    isLoading: false
                 });
                 return;
              }
              // Once the runtime is ready, we can safely call the initializer.
              scadEngine = await openscad();
              isReady = true;
              self.postMessage({ isLoading: false }); // Signal that initial loading is complete.
              resolve(scadEngine);
            } catch (e) {
                const errorMessage = e instanceof Error ? e.message : String(e);
                const detailedError = "Failed to load OpenSCAD engine. This often means 'openscad.wasm' is missing. Please ensure both 'openscad.js' and 'openscad.wasm' are in the public/ directory. Original error: " + errorMessage;
                self.postMessage({ error: detailedError, isLoading: false });
            }
          },
        };

        // Load the main OpenSCAD script. Emscripten will automatically
        // use the Module object we defined for configuration.
        try {
            importScripts('${window.location.origin}/openscad.js');
        } catch(e) {
            const errorMessage = e instanceof Error ? e.message : String(e);
            const detailedError = "Failed to load OpenSCAD engine script (openscad.js). Please ensure it and 'openscad.wasm' are in the public/ directory. Original error: " + errorMessage;
            self.postMessage({
                 error: detailedError,
                 isLoading: false
            });
        }
      });

      self.onmessage = async (e) => {
        // Ensure the engine is ready before processing any messages.
        await readyPromise;
        if (!isReady || !scadEngine) {
            // If readiness failed, do not process messages.
            return;
        }

        const { scadCode, getBlob } = e.data;

        if (scadCode) {
          self.postMessage({ isLoading: true });
          try {
            // Compile the OpenSCAD code to an STL.
            const { stl } = await scadEngine.compile(scadCode, { output: 'stl' });
            
            // Post the result back to the main thread.
            if (getBlob) {
                self.postMessage({ stlBlob: new Blob([stl], { type: 'application/vnd.ms-pki.stl' }) });
            } else {
                self.postMessage({ stl }, [stl.buffer]);
            }
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during rendering.';
            self.postMessage({ error: errorMessage });
          } finally {
            self.postMessage({ isLoading: false });
          }
        }
      };
    `;
    
    const blob = new Blob([workerScript], { type: 'application/javascript' });
    const workerInstance = new Worker(URL.createObjectURL(blob));
    setWorker(workerInstance);

    workerInstance.onmessage = (e) => {
      // The worker will send isLoading: false once ready, or on fatal error.
      if (e.data.isLoading === false) {
        setIsLoading(false);
      }
      
      if (e.data.stl) {
        setStl(e.data.stl);
        setError(null);
        setIsLoading(false); // Also ensure loading is off on successful render.
      } else if (e.data.error) {
        setError(e.data.error);
        setStl(null);
        setIsLoading(false); // Ensure loading is off on error.
      } else if (e.data.stlBlob) {
        if (blobPromiseResolveRef.current) {
          blobPromiseResolveRef.current(e.data.stlBlob);
          blobPromiseResolveRef.current = null;
        }
      }
    };
    
    // Initial loading state is true until the worker signals it's ready.
    setIsLoading(true);

    return () => {
      workerInstance.terminate();
    };
  }, []);

  const renderScad = useCallback((scadCode: string) => {
    if (worker) {
      setError(null);
      // We no longer set loading:true here, the worker manages its own state.
      worker.postMessage({ scadCode });
    }
  }, [worker]);

  const getStlBlob = useCallback((scadCode: string): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      if (worker) {
        blobPromiseResolveRef.current = resolve;
        worker.postMessage({ scadCode, getBlob: true });
      } else {
        reject(new Error("Worker not initialized."));
      }
    });
  }, [worker]);

  return { stl, error, isLoading, renderScad, getStlBlob };
}
