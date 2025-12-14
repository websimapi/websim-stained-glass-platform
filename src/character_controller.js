import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';

export class CharacterController {
    constructor(scene, camera, controls) {
        this.scene = scene;
        this.camera = camera;
        this.controls = controls;
        
        this.model = null;
        this.mixer = null;
        this.animations = {};
        this.currentAction = null;
        
        // Input State
        this.input = {
            forward: false,
            backward: false,
            left: false,
            right: false,
            shift: false,
            space: false
        };
        
        // Physics/Movement State
        this.state = {
            onGround: true,
            velocity: new THREE.Vector3(),
            isJumping: false
        };

        // Configuration
        this.WALK_SPEED = 2.5;
        this.RUN_SPEED = 8.0;
        this.JUMP_FORCE = 6.0;
        this.GRAVITY = -20.0;
        this.FADE_DURATION = 0.2;
        
        // Scale will be calculated dynamically
        this.SCALE = 1.0; 

        this._createPlaceholder();
        this._initInput();
        this._loadAssets();
    }

    _createPlaceholder() {
        // Temporary visible mesh until model loads
        const geometry = new THREE.CapsuleGeometry(0.4, 1.8, 4, 8);
        const material = new THREE.MeshStandardMaterial({ color: 0xff0000, wireframe: true });
        this.placeholder = new THREE.Mesh(geometry, material);
        this.placeholder.position.set(0, 0.9, 0);
        this.scene.add(this.placeholder);
    }

    _initInput() {
        document.addEventListener('keydown', (e) => this._onKey(e, true));
        document.addEventListener('keyup', (e) => this._onKey(e, false));
    }

    _onKey(event, pressed) {
        switch(event.code) {
            case 'KeyW': this.input.forward = pressed; break;
            case 'KeyS': this.input.backward = pressed; break;
            case 'KeyA': this.input.left = pressed; break;
            case 'KeyD': this.input.right = pressed; break;
            case 'ShiftLeft': 
            case 'ShiftRight': this.input.shift = pressed; break;
            case 'Space': 
                if (pressed && this.state.onGround) this._jump(); 
                break;
        }
    }

    _jump() {
        if (!this.model) return;
        
        this.state.velocity.y = this.JUMP_FORCE;
        this.state.onGround = false;
        
        // Decide which jump animation to play
        let jumpAnimName = 'inplace_jump';
        if (this.input.forward || this.input.backward || this.input.left || this.input.right) {
            jumpAnimName = 'run_jump';
        }
        
        const jumpClip = this.animations[jumpAnimName];
        if (jumpClip && this.mixer) {
            const action = this.mixer.clipAction(jumpClip);
            action.reset();
            action.setLoop(THREE.LoopOnce);
            action.clampWhenFinished = true;
            
            // Fade out running if it's playing
            if (this.currentAction) {
                this.currentAction.fadeOut(0.1);
            }
            
            action.play();
            
            // Note: We don't set this.currentAction to jump because jump is one-shot.
            // Logic in update() will handle resuming run/idle after jump
        }
    }

    _loadAssets() {
        const fbxLoader = new FBXLoader();
        const mtlLoader = new MTLLoader();
        
        // 1. Load the "Idle" FBX as the base container & animation source
        fbxLoader.load('/idle.fbx', (fbx) => {
            if (this.placeholder) {
                this.scene.remove(this.placeholder);
                this.placeholder = null;
            }

            this.model = fbx;
            
            // Auto-scaling logic
            const bbox = new THREE.Box3().setFromObject(this.model);
            const size = new THREE.Vector3();
            bbox.getSize(size);
            
            // Target height ~1.8m
            const currentHeight = size.y;
            if (currentHeight > 0) {
                const targetHeight = 1.8;
                this.SCALE = targetHeight / currentHeight;
            } else {
                this.SCALE = 1.0; // Fallback
            }
            
            this.model.scale.setScalar(this.SCALE);
            this.model.position.set(0, 0.1, 0); // Ground level
            
            this.scene.add(this.model);
            
            // 2. Load and apply materials with forceful fallback
            mtlLoader.load('/An_Adventurous_Elven_Companion.mtl', (materials) => {
                materials.preload();
                // Get the first material from the MTL file
                let customMaterial = null;
                const matValues = Object.values(materials.materials);
                if (matValues.length > 0) {
                    customMaterial = matValues[0];
                }

                this.model.traverse(c => {
                    if (c.isMesh) {
                        c.castShadow = true;
                        c.receiveShadow = true;
                        c.frustumCulled = false; // Prevent culling issues
                        
                        // Force apply the loaded material if available
                        if (customMaterial) {
                            c.material = customMaterial;
                        } else {
                            // If no MTL material found, ensure we have a visible material
                            if (!c.material) {
                                c.material = new THREE.MeshStandardMaterial({ color: 0x888888 });
                            }
                        }
                        
                        // Ensure visibility
                        if (c.material) {
                            c.material.side = THREE.DoubleSide;
                            c.material.needsUpdate = true;
                        }
                    }
                });
            }, undefined, (err) => {
                 // If MTL fails, ensure meshes are still visible
                 console.log("MTL failed, using default materials");
                 this.model.traverse(c => {
                    if (c.isMesh) {
                        c.castShadow = true;
                        c.receiveShadow = true;
                        if (!c.material) c.material = new THREE.MeshStandardMaterial({ color: 0xaaaaaa });
                    }
                 });
            });

            // 3. Initialize Mixer
            this.mixer = new THREE.AnimationMixer(this.model);
            
            // Set Idle
            if (fbx.animations.length > 0) {
                const clip = fbx.animations[0];
                clip.name = 'idle';
                this.animations['idle'] = clip;
                
                const action = this.mixer.clipAction(clip);
                action.play();
                this.currentAction = action;
            }

            // 4. Load other animations
            // Use encoded URIs to handle spaces/parentheses in filenames safely
            this._loadAnim('/run%20(2).fbx', 'run');
            this._loadAnim('/walk.fbx', 'walk');
            this._loadAnim('/inplace_jump%20(2).fbx', 'inplace_jump');
            this._loadAnim('/run_jump%20(2).fbx', 'run_jump');
            
        }, undefined, (err) => {
            console.error("Error loading FBX:", err);
            // Re-add placeholder if loading failed
            this._createPlaceholder();
        });
    }

    _loadAnim(url, name) {
        const loader = new FBXLoader();
        loader.load(url, (fbx) => {
            if (fbx.animations.length > 0) {
                const clip = fbx.animations[0];
                clip.name = name;
                this.animations[name] = clip;
            }
        }, undefined, (err) => {
            console.warn(`Failed to load animation ${name} from ${url}:`, err);
        });
    }

    update(delta) {
        const activeObject = this.model || this.placeholder;
        if (!activeObject) return;

        // 1. Movement Logic
        const camForward = new THREE.Vector3();
        this.camera.getWorldDirection(camForward);
        camForward.y = 0;
        camForward.normalize();
        
        const camRight = new THREE.Vector3();
        camRight.crossVectors(camForward, new THREE.Vector3(0, 1, 0));
        
        const moveVec = new THREE.Vector3();
        if (this.input.forward) moveVec.add(camForward);
        if (this.input.backward) moveVec.sub(camForward);
        if (this.input.right) moveVec.add(camRight);
        if (this.input.left) moveVec.sub(camRight);
        
        let isMoving = moveVec.lengthSq() > 0.001;
        const currentSpeed = this.input.shift ? this.RUN_SPEED : this.WALK_SPEED;

        if (isMoving) {
            moveVec.normalize();
            
            // Rotate character
            const targetRotation = Math.atan2(moveVec.x, moveVec.z);
            const targetQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetRotation);
            activeObject.quaternion.slerp(targetQuat, 10 * delta);
            
            // Move character
            activeObject.position.addScaledVector(moveVec, currentSpeed * delta);
        }

        // 2. Gravity & Floor
        if (!this.state.onGround) {
            this.state.velocity.y += this.GRAVITY * delta;
            activeObject.position.y += this.state.velocity.y * delta;
            
            // Platform collision (Ground at y=0.1)
            if (activeObject.position.y <= 0.1) {
                activeObject.position.y = 0.1;
                this.state.onGround = true;
                this.state.velocity.y = 0;
                
                // Landed - Fade out jump?
                // The loop below handles returning to run/idle
            }
        } else {
             activeObject.position.y = 0.1;
        }

        // 3. Animation State
        if (this.mixer) {
            // Priority: Jump > Run/Walk > Idle
            
            // We check if a jump action is currently playing
            const jumpAction = this.animations['inplace_jump'] ? this.mixer.clipAction(this.animations['inplace_jump']) : null;
            const runJumpAction = this.animations['run_jump'] ? this.mixer.clipAction(this.animations['run_jump']) : null;
            
            const isJumping = (jumpAction && jumpAction.isRunning()) || (runJumpAction && runJumpAction.isRunning());

            if (!isJumping && this.state.onGround) {
                let animName = 'idle';
                if (isMoving) {
                    animName = this.input.shift ? 'run' : 'walk';
                }

                const clip = this.animations[animName];
                if (clip) {
                    const action = this.mixer.clipAction(clip);
                    if (this.currentAction !== action) {
                        if (this.currentAction) this.currentAction.fadeOut(this.FADE_DURATION);
                        this.currentAction = action;
                        action.reset().fadeIn(this.FADE_DURATION).play();
                    }
                }
            }

            this.mixer.update(delta);
        }

        // 4. Update Camera Target
        // Follow the player smoothly
        const targetPos = activeObject.position.clone();
        targetPos.y += 1.5; // Look at chest/head level
        this.controls.target.lerp(targetPos, 0.1);
        this.controls.update();
    }
}

