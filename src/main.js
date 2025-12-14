import * as THREE from 'three';
import { createScene } from './scene_setup.js';
import { createPlatform } from './platform.js';
import { CharacterController } from './character_controller.js';

// Initialize Scene
const container = document.getElementById('canvas-container');
const { scene, camera, renderer, controls } = createScene();

container.appendChild(renderer.domElement);

// Create and Add Platform
const platform = createPlatform();
scene.add(platform);

// Character
let character;
try {
    character = new CharacterController(scene, camera, controls);
} catch (err) {
    console.error("Error initializing character:", err);
}

// Animation Loop
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta();

    // Update character logic
    if (character) character.update(delta);

    // platform.rotation.y += 0.05 * delta; // Disabled rotation to focus on character

    // controls.update(); // handled inside character.update()
    renderer.render(scene, camera);
}

// Handle Window Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

// Start
animate();

