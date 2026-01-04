/**
 * SYSTEM 21 // OMEGA EXHIBITION
 * -----------------------------
 * 21 Unique Procedural Sculptures (Car, Phone, Plane, etc.)
 * Drag-to-Rotate Interaction
 * Cinematic Flight
 */

// --- UTILS ---
class EventBus {
    constructor() { this.events = {}; }
    on(e, cb) { (this.events[e] = this.events[e] || []).push(cb); }
    emit(e, d) { if(this.events[e]) this.events[e].forEach(cb => cb(d)); }
}
const Events = new EventBus();

class Store {
    constructor() {
        this.state = { 
            currentRoute: 0, isTransitioning: false, 
            mouse: {x:0, y:0}, rayMouse: new THREE.Vector2(),
            scroll: 0, scrollVel: 0, scrollTarget: 0,
            isDragging: false
        };
        this.proxy = new Proxy(this.state, {
            set: (t, k, v) => { t[k] = v; Events.emit('stateChange', {key: k, value: v}); return true; }
        });
        
        window.addEventListener('mousemove', e => {
            this.state.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            this.state.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
            this.state.rayMouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            this.state.rayMouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        });

        window.addEventListener('wheel', e => {
            if(this.state.isTransitioning) return;
            this.state.scrollTarget += e.deltaY * 0.02;
            if(Math.abs(e.deltaY) > 50) Events.emit('requestNav', e.deltaY > 0 ? 'next' : 'prev');
        });
    }
    get() { return this.proxy; }
    set(k, v) { this.proxy[k] = v; }
    
    updateScroll() {
        const diff = this.state.scrollTarget - this.state.scroll;
        this.state.scroll += diff * 0.05;
        this.state.scrollVel = diff * 0.05;
        
        const h = Math.min(Math.abs(this.state.scrollVel) * 500, 100);
        const bar = document.getElementById('vel-bar');
        bar.style.height = `${h}%`;
        bar.style.bottom = this.state.scrollVel > 0 ? '50%' : '50%';
        bar.style.top = this.state.scrollVel > 0 ? 'auto' : '50%';
    }
}
const AppState = new Store();

class Terminal {
    constructor() {
        this.el = document.getElementById('term-out');
        this.log("MUSEUM_CORE ONLINE");
        Events.on('stateChange', d => {
            if(d.key === 'currentRoute') this.log(`ARRIVING AT EXHIBIT 0${d.value}`);
        });
    }
    log(msg) {
        const line = document.createElement('div');
        line.className = 'line new';
        line.innerText = `> ${msg}`;
        this.el.prepend(line);
        if(this.el.children.length > 8) this.el.lastChild.remove();
    }
}

// --- WARP FX ---
class WarpSpeed {
    constructor() {
        this.canvas = document.getElementById('warp-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.stars = []; this.active = false;
        this.resize(); window.addEventListener('resize', ()=>this.resize());
        for(let i=0; i<300; i++) this.stars.push({x:Math.random()*this.w, y:Math.random()*this.h, z:Math.random()*2});
    }
    resize() { this.w=this.canvas.width=window.innerWidth; this.h=this.canvas.height=window.innerHeight; this.cx=this.w/2; this.cy=this.h/2; }
    start() { this.active=true; this.canvas.style.opacity=1; }
    stop() { this.active=false; this.canvas.style.opacity=0; }
    render() {
        if(!this.active && this.canvas.style.opacity==0) return;
        this.ctx.clearRect(0,0,this.w,this.h); this.ctx.fillStyle="rgba(255,255,255,0.8)";
        this.stars.forEach(s=>{
            s.z -= 0.2; if(s.z<=0) { s.z=2; s.x=Math.random()*this.w; s.y=Math.random()*this.h; }
            const k=128/s.z; const x=(s.x-this.cx)*k+this.cx; const y=(s.y-this.cy)*k+this.cy;
            const size = (1-s.z/2)*4;
            if(x>=0&&x<=this.w&&y>=0&&y<=this.h) this.ctx.fillRect(x,y,size,size);
        });
    }
}
const Warp = new WarpSpeed();

// --- TRANSITION STYLES ---
const TransitionStyles = Array(21).fill(0).map((_,i) => {
    const types = ['roll', 'slide', 'warp', 'dive', 'spin', 'direct'];
    return { type: types[i % types.length], dur: 2.5 };
});

// --- RENDERER & INTERACTION ---
class WebGLManager {
    constructor() {
        this.canvas = document.querySelector('#gl-canvas');
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 8000);
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.scene.fog = new THREE.FogExp2(0x020202, 0.0012);
        this.camera.position.z = 40;

        this.cameraRig = new THREE.Group();
        this.scene.add(this.cameraRig);
        this.cameraRig.add(this.camera);

        this.currentMesh = null;
        this.activeScenes = []; 
        
        // INTERACTION STATE
        this.drag = { isDown: false, startX: 0, startRot: 0, momentum: 0 };
        this.bindInteraction();

        // LIGHTING
        const ambient = new THREE.AmbientLight(0x222222);
        const spot1 = new THREE.SpotLight(0xff3c00, 2); spot1.position.set(50, 50, 50); spot1.lookAt(0,0,0);
        const spot2 = new THREE.SpotLight(0x00f0ff, 1.5); spot2.position.set(-50, 20, 50); spot2.lookAt(0,0,0);
        const topLight = new THREE.DirectionalLight(0xffffff, 0.5); topLight.position.set(0, 100, 0);
        this.scene.add(ambient, spot1, spot2, topLight);

        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth/window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }

    bindInteraction() {
        window.addEventListener('mousedown', (e) => {
            if(AppState.get().isTransitioning || !this.currentMesh) return;
            this.drag.isDown = true;
            this.drag.startX = e.clientX;
            this.drag.startRot = this.currentMesh.rotation.y;
            AppState.set('isDragging', true);
            document.body.style.cursor = 'grabbing';
        });

        window.addEventListener('mousemove', (e) => {
            if(!this.drag.isDown || !this.currentMesh) return;
            const dx = e.clientX - this.drag.startX;
            this.currentMesh.rotation.y = this.drag.startRot + (dx * 0.005);
            this.drag.momentum = dx * 0.0005; // Store momentum
        });

        window.addEventListener('mouseup', () => {
            this.drag.isDown = false;
            AppState.set('isDragging', false);
            document.body.style.cursor = 'crosshair';
        });
    }

    addScene(mesh, zIndex, updateFn) {
        if(mesh) {
            mesh.position.z = zIndex;
            mesh.position.y = -6; // Lower to frame nicely
            this.scene.add(mesh);
            this.activeScenes.push({ mesh, update: updateFn, z: zIndex });
        }
        this.activeScenes = this.activeScenes.filter(s => {
            if(s.z > this.cameraRig.position.z + 250) {
                this.scene.remove(s.mesh);
                return false;
            }
            return true;
        });
    }

    render(time) {
        const scroll = AppState.get().scroll;
        const vel = AppState.get().scrollVel;
        const mouse = AppState.get().mouse;
        
        document.getElementById('cam-pos').innerText = `DEPTH: ${Math.abs(this.cameraRig.position.z).toFixed(0)}`;

        // Inertia rotation when not dragging
        if(!this.drag.isDown && this.currentMesh) {
            this.currentMesh.rotation.y += this.drag.momentum;
            this.drag.momentum *= 0.95; // Dampen
        }

        // Camera Sway
        this.camera.rotation.y = mouse.x * 0.05;
        this.camera.rotation.x = mouse.y * 0.05;

        this.activeScenes.forEach(s => {
            if(s.update) s.update(time, 0, s.mesh, this.camera, null, this.scene, scroll, vel);
        });

        this.renderer.render(this.scene, this.camera);
    }
}
const GL = new WebGLManager();

// --- OBJECT FACTORY ---
const SceneConfigs = [
    { name: "NEURAL_CORE", type: "sphere_tech" }, // 0
    { name: "AERO_JET", type: "plane" }, // 1
    { name: "CYBER_AUTO", type: "car" }, // 2
    { name: "SMART_DEVICE", type: "phone" }, // 3
    { name: "OPTIC_LENS", type: "camera" }, // 4
    { name: "DATA_TOWER", type: "server" }, // 5
    { name: "LOUNGE_MOD", type: "chair" }, // 6
    { name: "DRONE_X1", type: "drone" }, // 7
    { name: "MONOLITH", type: "monolith" }, // 8
    { name: "GATEWAY", type: "arch" }, // 9
    { name: "FLUX_ENGINE", type: "engine" }, // 10
    { name: "NEBULA", type: "particles" }, // 11
    { name: "TERRAIN", type: "terrain" }, // 12
    { name: "PHYSICS", type: "cubes" }, // 13
    { name: "GRID_SYS", type: "grid" }, // 14
    { name: "VORTEX", type: "spiral" }, // 15
    { name: "PRISM", type: "glass" }, // 16
    { name: "MATRIX", type: "code" }, // 17
    { name: "GRAVITY", type: "blackhole" }, // 18
    { name: "ECHO", type: "radar" }, // 19
    { name: "FINAL_SINGULARITY", type: "end" } // 20
];

class ObjectFactory {
    static create(type) {
        const matSolid = new THREE.MeshStandardMaterial({color:0x222222, roughness:0.2, metalness:0.8});
        const matAccent = new THREE.MeshStandardMaterial({color:0xff3c00, emissive:0xff3c00, emissiveIntensity:0.5});
        const matGlass = new THREE.MeshPhysicalMaterial({roughness:0, transmission:1, thickness:2});
        const matWire = new THREE.MeshBasicMaterial({color:0xffffff, wireframe:true, opacity:0.1, transparent:true});

        let mesh = new THREE.Group();

        switch(type) {
            case 'plane':
                const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 12, 16), matSolid);
                fuselage.rotation.z = Math.PI/2;
                const wings = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 10), matSolid);
                const tail = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.2), matAccent);
                tail.position.set(-5, 1, 0);
                mesh.add(fuselage, wings, tail);
                break;
            case 'car':
                const chassis = new THREE.Mesh(new THREE.BoxGeometry(6, 1.5, 3), matSolid);
                const cabin = new THREE.Mesh(new THREE.BoxGeometry(3, 1, 2.5), matGlass);
                cabin.position.y = 1.3;
                const wGeo = new THREE.CylinderGeometry(0.8, 0.8, 0.5, 16);
                wGeo.rotateX(Math.PI/2);
                const w1 = new THREE.Mesh(wGeo, matAccent); w1.position.set(2, -0.5, 1.5);
                const w2 = w1.clone(); w2.position.set(2, -0.5, -1.5);
                const w3 = w1.clone(); w3.position.set(-2, -0.5, 1.5);
                const w4 = w1.clone(); w4.position.set(-2, -0.5, -1.5);
                mesh.add(chassis, cabin, w1, w2, w3, w4);
                break;
            case 'phone':
                const body = new THREE.Mesh(new THREE.BoxGeometry(4, 8, 0.3), matSolid);
                const screen = new THREE.Mesh(new THREE.BoxGeometry(3.6, 7.6, 0.05), new THREE.MeshStandardMaterial({color:0x000000, roughness:0}));
                screen.position.z = 0.16;
                const cam = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), matAccent);
                cam.position.set(0, 3.5, 0.17);
                mesh.add(body, screen, cam);
                break;
            case 'camera':
                const box = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 2), matSolid);
                const lens = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.5, 32), matSolid);
                lens.rotation.x = Math.PI/2; lens.position.z = 1.2;
                const lensGlass = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 32), matAccent);
                lensGlass.rotation.x = Math.PI/2; lensGlass.position.z = 2.0;
                mesh.add(box, lens, lensGlass);
                break;
            case 'chair':
                const seat = new THREE.Mesh(new THREE.BoxGeometry(4, 0.5, 4), matSolid);
                const back = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.5), matSolid);
                back.position.set(0, 2, -1.8);
                const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3), matWire);
                const l1 = leg.clone(); l1.position.set(1.8, -1.5, 1.8);
                const l2 = leg.clone(); l2.position.set(-1.8, -1.5, 1.8);
                const l3 = leg.clone(); l3.position.set(1.8, -1.5, -1.8);
                const l4 = leg.clone(); l4.position.set(-1.8, -1.5, -1.8);
                mesh.add(seat, back, l1, l2, l3, l4);
                break;
            case 'server':
                mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), matWire);
                const inner = new THREE.Mesh(new THREE.BoxGeometry(3.5, 9.5, 3.5), matSolid);
                mesh.add(inner);
                break;
            case 'monolith':
                mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 12, 1), new THREE.MeshStandardMaterial({color:0x050505, roughness:0}));
                break;
            case 'arch':
                const c1 = new THREE.Mesh(new THREE.BoxGeometry(2, 10, 2), matSolid); c1.position.x = -4;
                const c2 = new THREE.Mesh(new THREE.BoxGeometry(2, 10, 2), matSolid); c2.position.x = 4;
                const top = new THREE.Mesh(new THREE.BoxGeometry(10, 2, 2), matSolid); top.position.y = 6;
                mesh.add(c1, c2, top);
                break;
            case 'sphere_tech':
                mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(4, 2), matWire);
                const core = new THREE.Mesh(new THREE.SphereGeometry(2, 32, 32), matAccent);
                mesh.add(core);
                break;
            case 'drone':
                const dBody = new THREE.Mesh(new THREE.SphereGeometry(2, 32, 32), matSolid);
                const ring = new THREE.Mesh(new THREE.TorusGeometry(4, 0.2, 16, 100), matAccent);
                ring.rotation.x = Math.PI/2;
                mesh.add(dBody, ring);
                break;
            case 'particles':
                const geoP = new THREE.BufferGeometry();
                const posP = new Float32Array(3000*3);
                for(let i=0;i<9000;i++) posP[i]=(Math.random()-0.5)*20;
                geoP.setAttribute('position', new THREE.BufferAttribute(posP, 3));
                mesh = new THREE.Points(geoP, new THREE.PointsMaterial({color:0x00f0ff, size:0.1}));
                break;
            case 'cubes':
                mesh = new THREE.Group();
                for(let i=0;i<10;i++) {
                    const b = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), matSolid);
                    b.position.set((Math.random()-0.5)*8, (Math.random()-0.5)*8, (Math.random()-0.5)*8);
                    b.rotation.set(Math.random(), Math.random(), Math.random());
                    mesh.add(b);
                }
                break;
            case 'terrain':
                 const plane = new THREE.Mesh(new THREE.PlaneGeometry(15, 15, 20, 20), matWire);
                 plane.rotation.x = -Math.PI/2;
                 const arr = plane.geometry.attributes.position.array;
                 for(let i=0;i<arr.length;i+=3) arr[i+2] = Math.sin(arr[i])*2;
                 mesh.add(plane);
                 break;
            case 'end':
                const s = new THREE.Mesh(new THREE.SphereGeometry(3,64,64), matGlass);
                const t = new THREE.Mesh(new THREE.TorusKnotGeometry(5, 0.5, 100, 16), matWire);
                mesh.add(s, t);
                break;
            default:
                // Fallback for others (Matrix, Flux, etc)
                mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(3, 1, 100, 16), matSolid);
                break;
        }
        
        // Scale up for museum
        mesh.scale.set(2, 2, 2);
        return mesh;
    }
}

class View {
    constructor(index) {
        this.index = index;
        this.config = SceneConfigs[index] || { name: `EXHIBIT_${index}`, type: 'basic' };
        this.root = document.createElement('div');
        this.root.className = 'view-container';
    }
    
    async mount() {
        this.root.innerHTML = `<h1>${this.config.name}</h1><p class="caption">EXHIBIT 0${this.index} // ${this.config.type.toUpperCase()}</p>`;
        if(this.index === 0) this.root.innerHTML += `<button class="btn-primary interactive" onclick="Events.emit('requestNav', 'next')">ENTER EXHIBITION</button>`;
        document.querySelector('#app-mount').appendChild(this.root);
        setTimeout(()=>this.root.classList.add('active'), 100);
    }

    dispose() {
        this.root.classList.remove('active');
        setTimeout(()=>this.root.remove(), 1000);
    }

    getGeometry() {
        return ObjectFactory.create(this.config.type);
    }

    getUpdate() {
        return (time, beat, mesh) => {
            if(!mesh) return;
            // Idle Animation
            if(!AppState.get().isDragging) {
                mesh.rotation.y += 0.002;
                mesh.position.y = -6 + Math.sin(time)*0.5; // Hover
            }
        };
    }
}

// --- ROUTER & FLIGHT ENGINE ---
class Router {
    constructor() {
        this.idx = 0;
        this.nav = document.querySelector('.sys-nav');
        this.buildNav();
        Events.on('requestNav', dir => this.handleNav(dir));
        this.go(0);
    }

    buildNav() {
        SceneConfigs.forEach((c, i) => {
            const el = document.createElement('div');
            el.className = 'nav-link interactive';
            el.innerText = `0${i} ${c.name}`;
            el.onclick = () => this.flyTo(i);
            this.nav.appendChild(el);
        });
    }

    handleNav(dir) {
        let next = dir === 'next' ? this.idx + 1 : this.idx - 1;
        if(next < 0) next = SceneConfigs.length - 1;
        if(next >= SceneConfigs.length) next = 0;
        this.flyTo(next);
    }

    async flyTo(i) {
        if(i === this.idx || AppState.get().isTransitioning) return;
        AppState.set('isTransitioning', true);
        
        const style = TransitionStyles[i];
        const targetZ = i * -200 + 40; 
        const rig = GL.cameraRig;
        const cam = GL.camera;

        document.querySelectorAll('.nav-link').forEach((el, idx) => el.classList.toggle('active', idx===i));
        document.body.classList.add('in-flight'); 

        Warp.start();
        const rgb = document.getElementById('rgb-shift-layer');
        rgb.style.opacity = 1;

        if(this.currentView) this.currentView.dispose();
        this.currentView = new View(i);
        this.currentView.mount();
        
        GL.addScene(this.currentView.getGeometry(), i * -200, this.currentView.getUpdate());

        const tl = gsap.timeline({
            onComplete: () => {
                document.body.classList.remove('in-flight');
                Warp.stop();
                rgb.style.opacity = 0;
                gsap.to(cam.rotation, {z:0, x:0, y:0, duration: 1});
                gsap.to(cam.position, {x:0, y:0, duration: 1});
                AppState.set('isTransitioning', false);
            }
        });

        tl.to(rig.position, { z: targetZ, duration: style.dur, ease: "power2.inOut" });

        if(style.type === 'roll') {
            tl.to(cam.rotation, { z: Math.PI * 2, duration: style.dur, ease: "power2.inOut" }, 0);
        } else if (style.type === 'slide') {
            tl.to(cam.position, { x: 40, duration: style.dur/2, yoyo: true, repeat: 1 }, 0);
            tl.to(cam.rotation, { y: -0.8, duration: style.dur/2, yoyo: true, repeat: 1 }, 0);
        } else if (style.type === 'dive') {
            tl.to(cam.position, { y: -40, duration: style.dur/2, yoyo: true, repeat: 1 }, 0);
            tl.to(cam.rotation, { x: 0.8, duration: style.dur/2, yoyo: true, repeat: 1 }, 0);
        } else if (style.type === 'warp') {
            tl.to(cam, { fov: 160, duration: style.dur/2, yoyo: true, repeat: 1 }, 0);
        } else if (style.type === 'spin') {
            tl.to(cam.rotation, { z: -Math.PI, duration: style.dur }, 0);
        }

        this.idx = i;
        AppState.set('currentRoute', i);
    }

    go(i) {
        this.idx = i;
        this.currentView = new View(i);
        this.currentView.mount();
        GL.addScene(this.currentView.getGeometry(), i * -200, this.currentView.getUpdate());
        GL.cameraRig.position.z = i * -200 + 40;
        document.querySelectorAll('.nav-link').forEach((el, idx) => el.classList.toggle('active', idx===i));
    }
}

class App {
    constructor() {
        this.router = new Router();
        this.term = new Terminal();
        this.time = 0;
        gsap.ticker.add((t, dt) => {
            this.time += dt * 0.001;
            AppState.updateScroll();
            GL.render(this.time);
            Warp.render();
            document.getElementById('fps-monitor').innerText = `FPS: ${Math.round(1000/dt)}`;
        });
    }
}

window.onload = () => new App();