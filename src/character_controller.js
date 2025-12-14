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
        this.WALK_SPEED = 4.0;
        this.RUN_SPEED = 8.0;
        this.JUMP_FORCE = 6.0;
        this.GRAVITY = -20.0;
        this.FADE_DURATION = 0.2;
        
        // Scale factor - Mixamo FBXs are usually in cm, so 0.01 converts to meters
        this.SCALE = 0.015; 

        this._initInput();
        this._loadAssets();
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
        
        // 1. Load the "Run" FBX as the base model
        // We assume it contains the mesh. If not, we fallback to OBJ.
        fbxLoader.load('/run (2).fbx', (fbx) => {
            this.model = fbx;
            this.model.scale.setScalar(this.SCALE);
            this.model.position.set(0, 0.1, 0); // Start on platform
            
            this.scene.add(this.model);

            // Enable shadows
            this.model.traverse(c => {
                if (c.isMesh) {
                    c.castShadow = true;
                    c.receiveShadow = true;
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

            // Check if mesh exists in FBX
            let hasMesh = false;
            this.model.traverse(c => { if(c.isMesh) hasMesh = true; });

            if (!hasMesh) {
                console.warn("FBX contains no mesh, attempting to load OBJ fallback...");
                this._loadFallbackOBJ();
            } else {
                console.log("FBX mesh loaded successfully.");
            }

            // Load other animations
            this._loadAnim('/inplace_jump (2).fbx', 'inplace_jump');
            this._loadAnim('/run_jump (2).fbx', 'run_jump');
            
        }, undefined, (err) => console.error("Error loading FBX:", err));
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
        const mtlLoader = new MTLLoader();
        mtlLoader.load('/An_Adventurous_Elven_Companion.mtl', (materials) => {
            materials.preload();
            const objLoader = new OBJLoader();
            objLoader.setMaterials(materials);
            objLoader.load('/An_Adventurous_Elven_Companion.obj', (obj) => {
                // Attach OBJ to the FBX root or just the model container
                // Note: It won't animate with bones, but it will move with the controller
                obj.scale.setScalar(1.0); // Adjust as needed
                this.model.add(obj); 
            });
        });
    }

    update(delta) {
        if (!this.model || !this.mixer) return;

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
            this.model.quaternion.slerp(targetQuat, 10 * delta);
            
            // Move character
            this.model.position.addScaledVector(moveVec, currentSpeed * delta);
        }

        // 2. Gravity & Floor
        if (!this.state.onGround) {
            this.state.velocity.y += this.GRAVITY * delta;
            this.model.position.y += this.state.velocity.y * delta;
            
            // Platform collision (Ground at y=0.1)
            if (this.model.position.y <= 0.1) {
                this.model.position.y = 0.1;
                this.state.onGround = true;
                this.state.velocity.y = 0;
                
                // Landed - Fade out jump?
                // The loop below handles returning to run/idle
            }
        } else {
             this.model.position.y = 0.1;
        }

        // 3. Animation State
        // Priority: Jump > Run/Walk > Idle
        
        // We check if a jump action is currently playing
        const jumpAction = this.animations['inplace_jump'] ? this.mixer.clipAction(this.animations['inplace_jump']) : null;
        const runJumpAction = this.animations['run_jump'] ? this.mixer.clipAction(this.animations['run_jump']) : null;
        
        const isJumping = (jumpAction && jumpAction.isRunning()) || (runJumpAction && runJumpAction.isRunning());

        if (!isJumping && this.state.onGround) {
            if (isMoving) {
                const runClip = this.animations['run'];
                if (runClip) {
                    const action = this.mixer.clipAction(runClip);
                    if (this.currentAction !== action) {
                        if (this.currentAction) this.currentAction.fadeOut(this.FADE_DURATION);
                        this.currentAction = action;
                        action.reset().fadeIn(this.FADE_DURATION).play();
                    }
                    // Adjust speed based on Walk/Run input
                    action.timeScale = this.input.shift ? 1.0 : 0.5;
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

        // 4. Update Camera Target
        // Follow the player smoothly
        const targetPos = this.model.position.clone();
        targetPos.y += 1.5; // Look at chest/head level
        this.controls.target.lerp(targetPos, 0.1);
        this.controls.update();
    }
}

