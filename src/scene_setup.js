import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createScene() {
    // 1. Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000); // Black void
    scene.fog = new THREE.FogExp2(0x000000, 0.002); // Soft fade into distance

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    // Position high up and slightly back for a top-down angled view
    // Moved to the opposite side (-Z) as requested
    camera.position.set(0, 40, -20); 
    camera.lookAt(0, 0, 0);

    // 3. Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Optimize performance on high-dpi mobile
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // 4. Lighting
    // Ambient light for base visibility
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
    scene.add(ambientLight);

    // Spotlight to dramatize the platform (acting like a skylight)
    const spotLight = new THREE.SpotLight(0xffffff, 2000);
    // Adjusted spotlight position to match new camera side
    spotLight.position.set(10, 50, -10);
    spotLight.angle = Math.PI / 4;
    spotLight.penumbra = 0.5;
    spotLight.decay = 2;
    spotLight.distance = 200;
    spotLight.castShadow = true;
    spotLight.shadow.mapSize.width = 1024;
    spotLight.shadow.mapSize.height = 1024;
    scene.add(spotLight);

    // Point light closer to surface to simulate "glow" from the glass if needed
    const pointLight = new THREE.PointLight(0xffaa00, 50, 50);
    pointLight.position.set(0, 5, 0);
    scene.add(pointLight);

    // 5. Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 - 0.1; // Prevent going below the platform
    controls.minDistance = 10;
    controls.maxDistance = 100;

    return { scene, camera, renderer, controls };
}

