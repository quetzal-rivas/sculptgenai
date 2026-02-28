'use client';

import { useEffect, useRef, forwardRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { useScadWorker } from '@/hooks/use-scad-worker';
import { Skeleton } from './ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadFile } from '@/lib/utils';

interface Viewer3DProps {
  scadCode: string;
}

export const Viewer3D = forwardRef<HTMLDivElement, Viewer3DProps>(({ scadCode }, ref) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const { stl, error, isLoading, renderScad, getStlBlob } = useScadWorker();

  useEffect(() => {
    if (scadCode) {
      renderScad(scadCode);
    }
  }, [scadCode, renderScad]);
  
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

  useEffect(() => {
    if (!mountRef.current) return;

    const currentMount = mountRef.current;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      rendererRef.current = renderer;
    } catch (e: any) {
      console.error("WebGL initialization error:", e);
      setWebglError(`Error creating WebGL context. Your browser may not support WebGL, or it may be disabled.`);
      return;
    }

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('hsl(var(--background))');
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

    // Grid Helper
    const gridHelper = new THREE.GridHelper(100, 20, 0xaaaaaa, 0x555555);
    scene.add(gridHelper);

    // Handle Resize
    const handleResize = () => {
      if (!currentMount || !cameraRef.current || !rendererRef.current) return;
      cameraRef.current.aspect = currentMount.clientWidth / currentMount.clientHeight;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(currentMount.clientWidth, currentMount.clientHeight);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(currentMount);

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
    if (!sceneRef.current || !stl) return;
    const scene = sceneRef.current;
    
    // Clear previous model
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
    
    // Center and scale model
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
    <div className="flex-1 w-full h-full relative" ref={ref}>
      <div ref={mountRef} className="w-full h-full" />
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
