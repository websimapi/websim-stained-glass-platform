import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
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
        
        // Scale factor - Mixamo FBXs are usually in cm, so 0.01 converts to meters
        this.SCALE = 0.015; 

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
            
            this.scene.add(new THREE.ArrowHelper(new THREE.Vector3(0,1,0), this.model.position, 1, 0xffff00));
        }
    }

    _loadAssets() {
        const fbxLoader = new FBXLoader();
        
        // 1. Load the "Run" FBX as the base container & animation source
        fbxLoader.load('/run (2).fbx', (fbx) => {
            if (this.placeholder) {
                this.scene.remove(this.placeholder);
                this.placeholder = null;
            }

            this.model = fbx;
            this.model.scale.setScalar(this.SCALE);
            this.model.position.set(0, 0.1, 0); 
            
            this.scene.add(this.model);

            // Hide any generic mesh inside the FBX so we can show the OBJ
            // We do this immediately so we don't see the "dummy" character
            this.model.traverse(c => {
                if (c.isMesh) {
                    c.visible = false;
                    c.castShadow = false;
                    c.receiveShadow = false;
                }
            });

            // Initialize Mixer
            this.mixer = new THREE.AnimationMixer(this.model);
            
            // Store the Run animation
            if (fbx.animations.length > 0) {
                const clip = fbx.animations[0];
                clip.name = 'run';
                this.animations['run'] = clip;
            }

            // Always attempt to load the OBJ character the user requested
            // This ensures we see the correct model even if the FBX has a dummy mesh
            this._loadFallbackOBJ();

            // Load other animations
            this._loadAnim('/inplace_jump (2).fbx', 'inplace_jump');
            this._loadAnim('/run_jump (2).fbx', 'run_jump');
            this._loadAnim('/walk.fbx', 'walk');
            
        }, undefined, (err) => {
            console.error("Error loading FBX:", err);
            // Fallback if FBX fails completely
            if (this.placeholder) {
                 this.scene.remove(this.placeholder);
                 this.placeholder = null;
            }
            this.model = new THREE.Group();
            this.scene.add(this.model);
            this._loadFallbackOBJ();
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
        });
    }

    _loadFallbackOBJ() {
        const loadOBJ = (materials) => {
            const objLoader = new OBJLoader();
            if (materials) {
                objLoader.setMaterials(materials);
            }
            objLoader.load('/An_Adventurous_Elven_Companion.obj', (obj) => {
                console.log("OBJ loaded successfully");
                
                // Process loaded mesh
                obj.traverse((child) => {
                    if (child.isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                        
                        // Ensure it's visible even if materials are weird
                        if (child.material) {
                            child.material.side = THREE.DoubleSide;
                        } else {
                            child.material = new THREE.MeshStandardMaterial({ color: 0xcccccc });
                        }
                    }
                });

                // Auto-scale logic
                const box = new THREE.Box3().setFromObject(obj);
                const size = box.getSize(new THREE.Vector3());
                const parentScale = this.model.scale.y || 1;
                
                if (size.y > 0) {
                    const targetHeight = 1.8; // Target height in meters
                    const scaleFactor = targetHeight / (size.y * parentScale);
                    obj.scale.setScalar(scaleFactor);
                    
                    // Create a container to easily offset the mesh to feet-level
                    const container = new THREE.Group();
                    container.add(obj);
                    
                    // Calculate offsets to center the model and align feet to bottom
                    const offsetY = -box.min.y * scaleFactor;
                    const offsetX = -((box.min.x + box.max.x) / 2) * scaleFactor;
                    const offsetZ = -((box.min.z + box.max.z) / 2) * scaleFactor;
                    
                    obj.position.set(offsetX, offsetY, offsetZ);
                    
                    this.model.add(container);
                } else {
                    this.model.add(obj);
                }
            }, 
            undefined, 
            (err) => console.error("Error loading OBJ:", err));
        };

        const mtlLoader = new MTLLoader();
        mtlLoader.setPath('/'); // Ensure textures are looked up in the root
        mtlLoader.load('/An_Adventurous_Elven_Companion.mtl', (materials) => {
            materials.preload();
            loadOBJ(materials);
        }, undefined, (err) => {
            console.warn("MTL failed to load, loading OBJ with default material", err);
            loadOBJ(null);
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
                if (isMoving) {
                    const animName = this.input.shift ? 'run' : 'walk';
                    const clip = this.animations[animName];
                    if (clip) {
                        const action = this.mixer.clipAction(clip);
                        if (this.currentAction !== action) {
                            if (this.currentAction) this.currentAction.fadeOut(this.FADE_DURATION);
                            this.currentAction = action;
                            action.reset().fadeIn(this.FADE_DURATION).play();
                        }
                        action.timeScale = 1.0;
                    }
                } else {
                    // Idle
                    if (this.currentAction) {
                        this.currentAction.fadeOut(this.FADE_DURATION);
                        this.currentAction = null;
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

