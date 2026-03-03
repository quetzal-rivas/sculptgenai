'use client';

import { useEffect, useRef, forwardRef, useState, useImperativeHandle } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { useScadWorker } from '@/hooks/use-scad-worker';
import { Skeleton } from './ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadFile } from '@/lib/utils';

export interface Viewer3DRef {
  clearDrawing: () => void;
  getCombinedImage: () => string | null;
}

interface Viewer3DProps {
  scadCode: string;
  isDrawingEnabled: boolean;
  theme: 'light' | 'dark';
}

export const Viewer3D = forwardRef<Viewer3DRef, Viewer3DProps>(({ scadCode, isDrawingEnabled, theme = 'dark' }, ref) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);

  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);

  const { stl, error, isLoading, renderScad, getStlBlob } = useScadWorker();

  useEffect(() => {
    // Don't try to render until the worker has signaled it's ready.
    // The worker sets isLoading to false once the WASM is initialized.
    if (scadCode && !isLoading) {
      renderScad(scadCode);
    }
  }, [scadCode, isLoading, renderScad]);
  
  const handleExportSTL = async () => {
    const blob = await getStlBlob(scadCode);
    if (blob) {
      downloadFile(blob, 'model.stl', 'application/vnd.ms-pki.stl');
    }
  };
  
  const handleExportPNG = () => {
    if (rendererRef.current) {
        const dataUrl = rendererRef.current.domElement.toDataURL('image/png');
        downloadFile(dataUrl, 'model.png', 'image/png');
    }
  }

  useEffect(() => {
    window.addEventListener('export-stl', handleExportSTL);
    window.addEventListener('export-png', handleExportPNG);
    return () => {
      window.removeEventListener('export-stl', handleExportSTL);
      window.removeEventListener('export-png', handleExportPNG);
    };
  }, [scadCode]);


  // Drawing Logic
  useEffect(() => {
    const drawCanvas = drawCanvasRef.current;
    if (!drawCanvas || !mountRef.current) return;
    
    const context = drawCanvas.getContext('2d');
    if (!context) return;

    const getPos = (e: MouseEvent | TouchEvent) => {
      const rect = drawCanvas.getBoundingClientRect();
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    };

    const startDrawing = (e: MouseEvent | TouchEvent) => {
      e.preventDefault();
      isDrawingRef.current = true;
      lastPosRef.current = getPos(e);
    };

    const draw = (e: MouseEvent | TouchEvent) => {
      if (!isDrawingRef.current || !lastPosRef.current) return;
      e.preventDefault();
      
      const currentPos = getPos(e);
      context.beginPath();
      context.moveTo(lastPosRef.current.x, lastPosRef.current.y);
      context.lineTo(currentPos.x, currentPos.y);
      context.strokeStyle = '#FF0000'; // Red color for drawing
      context.lineWidth = 3;
      context.lineCap = 'round';
      context.stroke();

      lastPosRef.current = currentPos;
    };

    const stopDrawing = () => {
      isDrawingRef.current = false;
      lastPosRef.current = null;
    };

    if (isDrawingEnabled) {
      if (controlsRef.current) controlsRef.current.enabled = false;
      drawCanvas.addEventListener('mousedown', startDrawing);
      drawCanvas.addEventListener('mousemove', draw);
      drawCanvas.addEventListener('mouseup', stopDrawing);
      drawCanvas.addEventListener('mouseout', stopDrawing);
      drawCanvas.addEventListener('touchstart', startDrawing, { passive: false });
      drawCanvas.addEventListener('touchmove', draw, { passive: false });
      drawCanvas.addEventListener('touchend', stopDrawing);
    }

    return () => {
      if (controlsRef.current) controlsRef.current.enabled = true;
      drawCanvas.removeEventListener('mousedown', startDrawing);
      drawCanvas.removeEventListener('mousemove', draw);
      drawCanvas.removeEventListener('mouseup', stopDrawing);
      drawCanvas.removeEventListener('mouseout', stopDrawing);
      drawCanvas.removeEventListener('touchstart', startDrawing);
      drawCanvas.removeEventListener('touchmove', draw);
      drawCanvas.removeEventListener('touchend', stopDrawing);
    };

  }, [isDrawingEnabled]);


  useImperativeHandle(ref, () => ({
    clearDrawing: () => {
      const canvas = drawCanvasRef.current;
      const context = canvas?.getContext('2d');
      if (canvas && context) {
        context.clearRect(0, 0, canvas.width, canvas.height);
      }
    },
    getCombinedImage: () => {
      if (!rendererRef.current || !drawCanvasRef.current) return null;

      const rendererCanvas = rendererRef.current.domElement;
      const drawCanvas = drawCanvasRef.current;
      
      // Force a render to make sure the buffer is up to date
      if (sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }

      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = rendererCanvas.width;
      tempCanvas.height = rendererCanvas.height;
      const tempCtx = tempCanvas.getContext('2d');
      if (!tempCtx) return null;

      tempCtx.drawImage(rendererCanvas, 0, 0);
      tempCtx.drawImage(drawCanvas, 0, 0);

      return tempCanvas.toDataURL('image/png');
    }
  }));


  useEffect(() => {
    if (!mountRef.current) return;
    const currentMount = mountRef.current;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      rendererRef.current = renderer;
    } catch (e: any) {
      setWebglError(`Error creating WebGL context. Your browser or environment may not support WebGL, or it might be disabled.`);
      return;
    }

    // Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(75, currentMount.clientWidth / currentMount.clientHeight, 0.1, 1000);
    camera.position.set(30, 30, 30);
    cameraRef.current = camera;
    
    // Renderer
    renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    currentMount.appendChild(renderer.domElement);
    
    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controlsRef.current = controls;

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(50, 50, 50);
    scene.add(directionalLight);

    // Handle Resize
    const handleResize = () => {
      if (!currentMount || !cameraRef.current || !rendererRef.current || !drawCanvasRef.current) return;
      const { clientWidth, clientHeight } = currentMount;
      cameraRef.current.aspect = clientWidth / clientHeight;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(clientWidth, clientHeight);
      
      // Sync drawing canvas size
      drawCanvasRef.current.width = clientWidth;
      drawCanvasRef.current.height = clientHeight;
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(currentMount);
    handleResize(); // Initial size set

    // Animation loop
    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      if(controlsRef.current) controlsRef.current.update();
      if(rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    };
    animate();

    return () => {
      resizeObserver.disconnect();
      cancelAnimationFrame(animationFrameId);
      if (controlsRef.current) controlsRef.current.dispose();
      if (currentMount && renderer.domElement) {
        if (currentMount.contains(renderer.domElement)) {
          currentMount.removeChild(renderer.domElement);
        }
      }
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    if (sceneRef.current) {
      if (gridRef.current) {
        sceneRef.current.remove(gridRef.current);
        gridRef.current.dispose();
      }

      if (theme === 'dark') {
        sceneRef.current.background = new THREE.Color('hsl(var(--background))');
        gridRef.current = new THREE.GridHelper(100, 20, 0xaaaaaa, 0x555555);
      } else {
        sceneRef.current.background = new THREE.Color(0xf9f9f9);
        gridRef.current = new THREE.GridHelper(100, 20, 0xaaaaaa, 0xe0e0e0);
      }
      sceneRef.current.add(gridRef.current);
    }
  }, [theme]);

  useEffect(() => {
    if (!sceneRef.current || !stl) return;
    const scene = sceneRef.current;
    
    const toRemove = scene.children.filter((child: THREE.Object3D) => child.userData.isModel);
    scene.remove(...toRemove);

    const loader = new STLLoader();
    const stlString = new TextDecoder().decode(stl);
    const geometry = loader.parse(stlString);
    const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color('hsl(var(--primary))'),
        metalness: 0.1,
        roughness: 0.5,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.isModel = true;
    
    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    
    mesh.position.x += mesh.position.x - center.x;
    mesh.position.y += mesh.position.y - center.y;
    mesh.position.z += mesh.position.z - center.z;

    const maxSize = Math.max(size.x, size.y, size.z);
    const scale = 50 / maxSize;
    mesh.scale.set(scale, scale, scale);

    scene.add(mesh);
    
  }, [stl]);

  return (
    <div className="flex-1 w-full h-full relative">
      <div ref={mountRef} className="w-full h-full" />
      <canvas
        ref={drawCanvasRef}
        className="absolute top-0 left-0 w-full h-full"
        style={{ pointerEvents: isDrawingEnabled ? 'auto' : 'none' }}
      />
      <div className={cn("absolute inset-0 flex items-center justify-center pointer-events-none", { 'hidden': !isLoading && !error && !webglError })}>
        {isLoading && (
            <div className="flex flex-col items-center gap-2 p-4 rounded-lg bg-background/80">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Generating 3D model...</p>
            </div>
        )}
        {(error || webglError) && (
            <Alert variant="destructive" className="max-w-sm pointer-events-auto">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Render Error</AlertTitle>
                <AlertDescription>{error || webglError}</AlertDescription>
            </Alert>
        )}
      </div>
    </div>
  );
});

Viewer3D.displayName = 'Viewer3D';
