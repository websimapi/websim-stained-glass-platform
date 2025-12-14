import * as THREE from 'three';

export function createPlatform() {
    const textureLoader = new THREE.TextureLoader();
    
    // Load the read-only asset
    const glassTexture = textureLoader.load('/image.png');
    glassTexture.colorSpace = THREE.SRGBColorSpace;
    
    // Ensure the texture fits the circular cap properly
    glassTexture.center.set(0.5, 0.5);
    // Removed rotation to align feet with positive Z axis (camera view)
    glassTexture.repeat.set(1, 1);
    
    // Geometry: RadiusTop, RadiusBottom, Height, RadialSegments
    // Large, flat cylinder
    const radius = 11;
    const height = 0.2;
    const segments = 64; 
    const geometry = new THREE.CylinderGeometry(radius, radius, height, segments);

    // Materials
    // CylinderGeometry accepts an array of materials: [side, top, bottom]
    
    // 1. Side Material (Dark, metallic structure)
    const sideMaterial = new THREE.MeshStandardMaterial({
        color: 0x000000,
        roughness: 0.3,
        metalness: 0.8
    });

    // 2. Top Material (The Stained Glass Image)
    // Using MeshPhysicalMaterial for realistic glass effects (transmission, refraction, etc.)
    const topMaterial = new THREE.MeshPhysicalMaterial({
        map: glassTexture,
        color: 0xffffff,
        metalness: 0.1,
        roughness: 0.05, // Very smooth surface
        transmission: 1.0, // Fully transmissive (glass)
        thickness: 0.5, // Volume thickness for refraction
        ior: 1.5, // Index of Refraction for glass
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        side: THREE.FrontSide,
        emissive: 0xffffff,
        emissiveMap: glassTexture,
        emissiveIntensity: 0.2 // Subtle inner glow to ensure visibility in the dark
    });

    // 3. Bottom Material (Black/Dark)
    const bottomMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 });

    const materialArray = [sideMaterial, topMaterial, bottomMaterial];

    const platform = new THREE.Mesh(geometry, materialArray);
    platform.receiveShadow = true;
    
    // Rotation removed to allow texture rotation to handle alignment
    // platform.rotation.y = -Math.PI / 2; 

    return platform;
}

