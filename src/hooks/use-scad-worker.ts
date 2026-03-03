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

      self.onmessage = async (e) => {
        const { scadCode, getBlob } = e.data;

        if (!scadEngine) {
          try {
            self.postMessage({ isLoading: true });
            
            // Pre-configure the module for the OpenSCAD script.
            // This is the standard Emscripten pattern to help the script find its .wasm file
            // when running in a web worker.
            self.Module = {
              locateFile: (path) => {
                if (path.endsWith('.wasm')) {
                  return '${window.location.origin}/openscad.wasm';
                }
                return path;
              }
            };

            importScripts('${window.location.origin}/openscad.wasm.js');
            
            if (typeof openscad !== 'function') {
              throw new Error("The OpenSCAD engine initializer ('openscad' function) was not found. The 'openscad.wasm.js' script may have failed to load or execute properly.");
            }
            
            // The engine will now initialize using the pre-configured Module object.
            scadEngine = await openscad();

          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            self.postMessage({ error: 'Failed to load OpenSCAD engine. This often means \\'openscad.wasm\\' is missing. Please ensure both \\'openscad.wasm.js\\' and \\'openscad.wasm\\' are in the public/ directory. Original error: ' + errorMessage });
            return;
          } finally {
            self.postMessage({ isLoading: false });
          }
        }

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
      if (e.data.stl) {
        setStl(e.data.stl);
        setError(null);
      } else if (e.data.error) {
        setError(e.data.error);
        setStl(null);
      } else if (e.data.isLoading !== undefined) {
        setIsLoading(e.data.isLoading);
      } else if (e.data.stlBlob) {
        if (blobPromiseResolveRef.current) {
          blobPromiseResolveRef.current(e.data.stlBlob);
          blobPromiseResolveRef.current = null;
        }
      }
    };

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
