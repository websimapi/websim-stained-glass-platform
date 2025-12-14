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
    const topMaterial = new THREE.MeshStandardMaterial({
        map: glassTexture,
        color: 0x000000, // Black background for transparency
        transparent: true,
        roughness: 0.2,
        metalness: 0.1,
        emissive: 0xffffff, // Slight self-illumination to look like glass
        emissiveMap: glassTexture,
        emissiveIntensity: 0.2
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

