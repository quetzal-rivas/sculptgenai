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
      let scadEngine;
      let isReady = false;
      const baseUrl = 'https://cdn.jsdelivr.net/gh/StlVault/openscad-wasm@v0.0.3-alpha';
      
      const readyPromise = new Promise((resolve) => {
        self.Module = {
          locateFile: (path) => {
            if (path.endsWith('.wasm')) {
              return \`\${baseUrl}/openscad.wasm\`;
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
              scadEngine = await openscad();
              isReady = true;
              self.postMessage({ isLoading: false });
              resolve(scadEngine);
            } catch (e) {
                const errorMessage = e instanceof Error ? e.message : String(e);
                const detailedError = "Failed to load OpenSCAD engine. Original error: " + errorMessage;
                self.postMessage({ error: detailedError, isLoading: false });
            }
          },
        };

        try {
            importScripts(\`\${baseUrl}/openscad.js\`);
        } catch(e) {
            const errorMessage = e instanceof Error ? e.message : String(e);
            const detailedError = "Failed to load OpenSCAD engine script (openscad.js). Please check the network connection and the CDN link. Original error: " + errorMessage;
            self.postMessage({
                 error: detailedError,
                 isLoading: false
            });
        }
      });

      self.onmessage = async (e) => {
        await readyPromise;
        if (!isReady || !scadEngine) {
            return;
        }

        const { scadCode, getBlob } = e.data;

        if (scadCode) {
          self.postMessage({ isLoading: true });
          try {
            const { stl } = await scadEngine.compile(scadCode, { output: 'stl' });
            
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
