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
      // This promise will resolve to the initialized OpenSCAD engine instance.
      let scadEnginePromise;

      // This function loads and initializes the OpenSCAD engine.
      // It's called only once when the worker starts.
      const initializeEngine = async () => {
        try {
          // This is the standard Emscripten pre-configuration pattern.
          // We define the 'Module' object on the worker's global scope ('self').
          // The 'openscad.wasm.js' script will look for this object upon loading.
          self.Module = {
            locateFile: (path) => {
              // The script needs to know where to find its .wasm companion file.
              // Since this worker is a blob, we must provide an absolute path.
              if (path.endsWith('.wasm')) {
                return '${window.location.origin}/openscad.wasm';
              }
              return path;
            },
          };

          // importScripts synchronously loads and executes the script in the worker's scope.
          importScripts('${window.location.origin}/openscad.wasm.js');
          
          // After the script runs, an 'openscad' function should be available globally.
          if (typeof openscad !== 'function') {
            throw new Error("The OpenSCAD engine initializer ('openscad' function) was not found. The 'openscad.wasm.js' script may have failed to load or execute properly.");
          }
          
          // Call the initializer to get the engine instance. This is an async operation.
          const engine = await openscad();
          return engine;

        } catch (error) {
          // If any part of the initialization fails, we post an error back to the main thread.
          const errorMessage = error instanceof Error ? error.message : String(error);
          self.postMessage({ 
            error: 'Failed to load OpenSCAD engine. This often means \\'openscad.wasm\\' is missing. Please ensure both \\'openscad.wasm.js\\' and \\'openscad.wasm\\' are in the public/ directory. Original error: ' + errorMessage,
            isLoading: false 
          });
          return null;
        }
      };

      // Start the engine initialization as soon as the worker is created.
      scadEnginePromise = initializeEngine();

      // This handler processes messages from the main thread (e.g., requests to render code).
      self.onmessage = async (e) => {
        // Wait for the engine to be fully loaded and ready.
        const scadEngine = await scadEnginePromise;
        if (!scadEngine) {
          // If the engine failed to load, do nothing. An error was already sent.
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
            self.postMessage({ error: error.message || 'An unknown error occurred during rendering.' });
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
      // We set isLoading to true when the worker starts, and only set it
      // to false once we get a final state message (either an error or the initial STL).
      if (e.data.isLoading === false) {
        setIsLoading(false);
      }
      
      if (e.data.stl) {
        setStl(e.data.stl);
        setError(null);
        setIsLoading(false); // Ensure loading is off on successful render
      } else if (e.data.error) {
        setError(e.data.error);
        setStl(null);
        setIsLoading(false); // Ensure loading is off on error
      } else if (e.data.stlBlob) {
        if (blobPromiseResolveRef.current) {
          blobPromiseResolveRef.current(e.data.stlBlob);
          blobPromiseResolveRef.current = null;
        }
      }
    };
    
    // The initial loading state should be true until the worker confirms otherwise.
    setIsLoading(true);

    return () => {
      workerInstance.terminate();
    };
  }, []);

  const renderScad = useCallback((scadCode: string) => {
    if (worker) {
      setError(null);
      worker.postMessage({ scadCode });
    }
  }, [worker]);

  const getStlBlob = useCallback((scadCode: string): Promise<Blob> => {
    return new Promise((resolve) => {
      if (worker) {
        blobPromiseResolveRef.current = resolve;
        worker.postMessage({ scadCode, getBlob: true });
      }
    });
  }, [worker]);

  return { stl, error, isLoading, renderScad, getStlBlob };
}
