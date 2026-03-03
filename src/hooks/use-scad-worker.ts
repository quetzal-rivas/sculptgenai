'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

export function useScadWorker() {
  const [worker, setWorker] = useState<Worker | null>(null);
  const [stl, setStl] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  
  const blobPromiseResolveRef = useRef<((blob: Blob) => void) | null>(null);


  useEffect(() => {
    console.log('[useScadWorker] Creating new worker.');
    
    const workerScript = `
      console.log('[SCAD Worker] Initializing...');
      let scadEngine;
      let isReady = false;
      const baseUrl = 'https://cdn.jsdelivr.net/gh/openscad/openscad-wasm@v0.0.2-alpha/dist';
      
      const readyPromise = new Promise((resolve) => {
        self.Module = {
          locateFile: (path) => {
            const fullPath = \`\${baseUrl}/\${path}\`;
            console.log(\`[SCAD Worker] Locating file: \${path} -> \${fullPath}\`);
            return fullPath;
          },
          onRuntimeInitialized: async () => {
            console.log('[SCAD Worker] Event: onRuntimeInitialized triggered.');
            try {
              if (typeof openscad !== 'function') {
                 const errorMsg = "OpenSCAD initializer ('openscad' function) not found. The engine script may have failed to load or is an incompatible version.";
                 console.error('[SCAD Worker] FATAL:', errorMsg);
                 self.postMessage({ error: errorMsg, isLoading: false });
                 return;
              }
              console.log('[SCAD Worker] Initializing OpenSCAD engine via openscad()...');
              scadEngine = await openscad();
              isReady = true;
              console.log('[SCAD Worker] SUCCESS: Engine is ready.');
              self.postMessage({ isLoading: false });
              resolve(scadEngine);
            } catch (e) {
                const errorMessage = e instanceof Error ? e.message : String(e);
                const detailedError = "CRITICAL ERROR during engine initialization. Original error: " + errorMessage;
                console.error('[SCAD Worker] ' + detailedError, e);
                self.postMessage({ error: detailedError, isLoading: false });
            }
          },
        };

        try {
            const scriptUrl = \`\${baseUrl}/openscad.js\`;
            console.log(\`[SCAD Worker] Attempting to import engine script from: \${scriptUrl}\`);
            importScripts(scriptUrl);
            console.log(\`[SCAD Worker] SUCCESS: Imported engine script.\`);
        } catch(e) {
            const errorMessage = e instanceof Error ? e.message : String(e);
            const detailedError = "FATAL: Failed to load OpenSCAD engine script (openscad.js). Please check network connection and CDN. Original error: " + errorMessage;
            console.error('[SCAD Worker] ' + detailedError, e);
            self.postMessage({ error: detailedError, isLoading: false });
        }
      });

      self.onmessage = async (e) => {
        console.log('[SCAD Worker] Event: onmessage received.', { data: e.data });
        
        console.log('[SCAD Worker] Awaiting engine readiness...');
        await readyPromise;
        if (!isReady || !scadEngine) {
            const errorMsg = "Compilation requested, but engine is not ready. Aborting.";
            console.error('[SCAD Worker] ' + errorMsg);
            self.postMessage({ error: errorMsg, isLoading: false });
            return;
        }
        console.log('[SCAD Worker] Engine is ready, proceeding with compilation.');

        const { scadCode, getBlob } = e.data;

        if (scadCode) {
          try {
            console.log('[SCAD Worker] Starting compilation for code:', scadCode);
            const startTime = performance.now();
            const { stl } = await scadEngine.compile(scadCode, { output: 'stl' });
            const endTime = performance.now();
            console.log(\`[SCAD Worker] SUCCESS: Compilation finished in \${(endTime - startTime).toFixed(2)}ms. STL size: \${stl.byteLength} bytes.\`);
            
            if (getBlob) {
                console.log('[SCAD Worker] Creating STL blob and posting back to main thread.');
                self.postMessage({ stlBlob: new Blob([stl], { type: 'application/vnd.ms-pki.stl' }), isLoading: false });
            } else {
                console.log('[SCAD Worker] Posting STL ArrayBuffer back to main thread.');
                self.postMessage({ stl, isLoading: false }, [stl.buffer]);
            }
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during rendering.';
            console.error('[SCAD Worker] ERROR: Compilation failed.', { originalError: error });
            self.postMessage({ error: errorMessage, isLoading: false });
          }
        } else {
            console.warn('[SCAD Worker] Received message without scadCode. Nothing to do.');
        }
      };
    `;
    
    const blob = new Blob([workerScript], { type: 'application/javascript' });
    const workerInstance = new Worker(URL.createObjectURL(blob));
    setWorker(workerInstance);

    workerInstance.onmessage = (e) => {
      console.log('[useScadWorker] Message received from worker:', e.data);

      if (e.data.isLoading !== undefined) {
        console.log(`[useScadWorker] Setting isLoading state to: ${e.data.isLoading}`);
        setIsLoading(e.data.isLoading);
      }
      
      if (e.data.stl) {
        console.log(`[useScadWorker] Received STL data (size: ${e.data.stl.byteLength}). Setting state.`);
        setStl(e.data.stl);
        setError(null);
      } else if (e.data.error) {
        console.error(`[useScadWorker] Received error from worker: "${e.data.error}"`);
        setError(e.data.error);
        setStl(null);
      } else if (e.data.stlBlob) {
        console.log(`[useScadWorker] Received STL Blob. Resolving blob promise.`);
        if (blobPromiseResolveRef.current) {
          blobPromiseResolveRef.current(e.data.stlBlob);
          blobPromiseResolveRef.current = null;
        }
      }
    };
    
    setIsLoading(true);

    return () => {
      console.log('[useScadWorker] Cleaning up and terminating worker.');
      workerInstance.terminate();
    };
  }, []);

  const renderScad = useCallback((scadCode: string) => {
    if (worker) {
      console.log('[useScadWorker] Calling renderScad. Posting message to worker.', { scadCode });
      setError(null);
      setIsLoading(true);
      worker.postMessage({ scadCode });
    } else {
      console.error('[useScadWorker] renderScad called but worker is not initialized.');
    }
  }, [worker]);

  const getStlBlob = useCallback((scadCode: string): Promise<Blob> => {
    console.log('[useScadWorker] Calling getStlBlob.');
    return new Promise((resolve, reject) => {
      if (worker) {
        blobPromiseResolveRef.current = resolve;
        worker.postMessage({ scadCode, getBlob: true });
      } else {
        console.error('[useScadWorker] getStlBlob called but worker is not initialized.');
        reject(new Error("Worker not initialized."));
      }
    });
  }, [worker]);

  return { stl, error, isLoading, renderScad, getStlBlob };
}
