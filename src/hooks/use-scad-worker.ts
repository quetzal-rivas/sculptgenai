'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

export function useScadWorker() {
  const [worker, setWorker] = useState<Worker | null>(null);
  const [stl, setStl] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  
  const blobPromiseResolveRef = useRef<((blob: Blob) => void) | null>(null);


  useEffect(() => {
    const workerScript = `
      console.log('[SCAD Worker] Initializing...');
      let scadEngine;
      let isReady = false;
      const baseUrl = 'https://cdn.jsdelivr.net/gh/openscad/openscad-wasm@master/dist';
      
      const readyPromise = new Promise((resolve) => {
        self.Module = {
          locateFile: (path) => {
            const fullPath = \`\${baseUrl}/\${path}\`;
            console.log(\`[SCAD Worker] Locating file: \${path} -> \${fullPath}\`);
            return fullPath;
          },
          onRuntimeInitialized: async () => {
            console.log('[SCAD Worker] Runtime initialized.');
            try {
              if (typeof openscad !== 'function') {
                 const errorMsg = "OpenSCAD initializer ('openscad' function) not found after runtime initialization. The script may be corrupt or of an incompatible version.";
                 console.error('[SCAD Worker] ' + errorMsg);
                 self.postMessage({
                    error: errorMsg,
                    isLoading: false
                 });
                 return;
              }
              console.log('[SCAD Worker] Initializing OpenSCAD engine...');
              scadEngine = await openscad();
              isReady = true;
              console.log('[SCAD Worker] Engine ready.');
              self.postMessage({ isLoading: false });
              resolve(scadEngine);
            } catch (e) {
                const errorMessage = e instanceof Error ? e.message : String(e);
                const detailedError = "Failed to load OpenSCAD engine. Original error: " + errorMessage;
                console.error('[SCAD Worker] ' + detailedError, e);
                self.postMessage({ error: detailedError, isLoading: false });
            }
          },
        };

        try {
            console.log('[SCAD Worker] Importing engine script from:', \`\${baseUrl}/openscad.js\`);
            importScripts(\`\${baseUrl}/openscad.js\`);
        } catch(e) {
            const errorMessage = e instanceof Error ? e.message : String(e);
            const detailedError = "Failed to load OpenSCAD engine script (openscad.js). Please check the network connection and the CDN link. Original error: " + errorMessage;
            console.error('[SCAD Worker] ' + detailedError, e);
            self.postMessage({
                 error: detailedError,
                 isLoading: false
            });
        }
      });

      self.onmessage = async (e) => {
        console.log('[SCAD Worker] Message received:', e.data);
        await readyPromise;
        if (!isReady || !scadEngine) {
            console.warn('[SCAD Worker] Received message but engine is not ready.');
            return;
        }

        const { scadCode, getBlob } = e.data;

        if (scadCode) {
          self.postMessage({ isLoading: true });
          console.log('[SCAD Worker] Compiling OpenSCAD code...');
          try {
            const startTime = performance.now();
            const { stl } = await scadEngine.compile(scadCode, { output: 'stl' });
            const endTime = performance.now();
            console.log(\`[SCAD Worker] Compilation successful in \${(endTime - startTime).toFixed(2)}ms. STL size: \${stl.byteLength} bytes.\`);
            
            if (getBlob) {
                console.log('[SCAD Worker] Creating STL blob.');
                self.postMessage({ stlBlob: new Blob([stl], { type: 'application/vnd.ms-pki.stl' }) });
            } else {
                console.log('[SCAD Worker] Sending STL data back to main thread.');
                self.postMessage({ stl }, [stl.buffer]);
            }
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during rendering.';
            console.error('[SCAD Worker] Compilation error:', errorMessage);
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
      if (e.data.isLoading !== undefined) {
        setIsLoading(e.data.isLoading);
      }
      
      if (e.data.stl) {
        setStl(e.data.stl);
        setError(null);
      } else if (e.data.error) {
        setError(e.data.error);
        setStl(null);
      } else if (e.data.stlBlob) {
        if (blobPromiseResolveRef.current) {
          blobPromiseResolveRef.current(e.data.stlBlob);
          blobPromiseResolveRef.current = null;
        }
      }
    };
    
    setIsLoading(true);

    return () => {
      workerInstance.terminate();
    };
  }, []);

  const renderScad = useCallback((scadCode: string) => {
    if (worker) {
      setError(null);
      setIsLoading(true);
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
