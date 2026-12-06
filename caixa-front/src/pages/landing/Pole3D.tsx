import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { cn } from "@/lib/cn";
import { hasFinePointer, prefersReducedMotion } from "./cut";

/*
 * The hero's barber pole, in 3D (three.js, loaded only by the landing: LandingPage lazy-imports this file).
 * A striped core turning inside a glass tube, chrome caps lit by a studio environment (RoomEnvironment).
 * - Computer: the pole leans toward the mouse; scrolling the page makes the stripes run faster.
 * - Phone: scrolling runs the stripes too, and a finger dragged sideways on the pole spins it (with inertia).
 *   touch-action: pan-y keeps vertical scrolling for the page.
 * - Enters once (falls in and turns) when `play` becomes true; rests still under reduced motion.
 * Kept light: draws only while on screen and the tab is visible; pixel ratio capped (1.75 computer, 1.25 phone)
 *   and no antialias on dense screens; plain standard materials (no clearcoat); 48-sided parts; 30 fps on phones.
 * - The page cut (cut.ts) sends "crias:snapshot": the pole draws one frame right then, so the canvas can be copied
 *   without keeping every frame (no preserveDrawingBuffer).
 * Colors are the pole's own (the same in both themes), as in BrandMark.
 */

const RED = "#b3261e";
const BLUE = "#1f4e79";
const GLASS = "#fffdf9";

/** One seamless tile of 45° stripes: red, white, blue, white. */
function stripeTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const band = size / 4;
  const colors = [RED, GLASS, BLUE, GLASS];
  // Diagonal bands x + y = c, drawn wide enough to cover the tile and its wrap.
  for (let k = -8; k < 12; k++) {
    ctx.fillStyle = colors[((k % 4) + 4) % 4]!;
    const c = k * band;
    ctx.beginPath();
    ctx.moveTo(c, 0);
    ctx.lineTo(c + band, 0);
    ctx.lineTo(c + band - size, size);
    ctx.lineTo(c - size, size);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export default function Pole3D({ play, className, onFail }: { play: boolean; className?: string; onFail?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playRef = useRef(play);
  useEffect(() => {
    playRef.current = play;
  }, [play]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const still = prefersReducedMotion();
    const fine = hasFinePointer();
    const dpr = Math.min(window.devicePixelRatio || 1, fine ? 1.5 : 1.25);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: (window.devicePixelRatio || 1) < 2, alpha: true, powerPreference: "low-power" });
    } catch {
      onFail?.();
      return undefined;
    }
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping; // keeps the pole red and blue close to the brand colors

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTex = pmrem.fromScene(room, 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
    const H = 2.7; // glass height
    const R = 0.5; // glass radius

    // ── The pole
    const pole = new THREE.Group();
    const tilt = new THREE.Group(); // leans with the mouse / sways
    const spin = new THREE.Group(); // turns (drag, idle)
    tilt.add(spin);
    pole.add(tilt);
    scene.add(pole);

    const stripes = stripeTexture();
    // Two red stripes around; enough tiles along the height to keep them at 45°.
    const coreR = R * 0.86;
    const around = 2;
    stripes.repeat.set(around, (around * H) / (2 * Math.PI * coreR));
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(coreR, coreR, H, 48, 1, true),
      new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.38, envMapIntensity: 0.6 }),
    );
    spin.add(core);

    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, H, 48, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, envMapIntensity: 2, depthWrite: false }),
    );
    tilt.add(glass);

    const chrome = new THREE.MeshStandardMaterial({ color: 0xe8e6e1, metalness: 1, roughness: 0.16, envMapIntensity: 1.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c1b19, metalness: 0.4, roughness: 0.45 });
    const part = (geo: THREE.BufferGeometry, y: number, mat: THREE.Material = chrome) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      tilt.add(m);
      return m;
    };
    // top: ring, dome, neck, ball
    part(new THREE.CylinderGeometry(R + 0.07, R + 0.07, 0.14, 48), H / 2 + 0.07);
    part(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.05, 48), H / 2 + 0.165, dark);
    const dome = part(new THREE.SphereGeometry(R + 0.06, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), H / 2 + 0.19);
    dome.scale.y = 0.5;
    part(new THREE.CylinderGeometry(0.07, 0.11, 0.16, 48), H / 2 + 0.52);
    part(new THREE.SphereGeometry(0.17, 32, 16), H / 2 + 0.72);
    // bottom: ring, taper, tip
    part(new THREE.CylinderGeometry(R + 0.07, R + 0.07, 0.14, 48), -H / 2 - 0.07);
    part(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.05, 48), -H / 2 - 0.165, dark);
    part(new THREE.CylinderGeometry(R + 0.06, 0.16, 0.42, 48), -H / 2 - 0.4);
    part(new THREE.SphereGeometry(0.13, 24, 12), -H / 2 - 0.66);

    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(2.5, 3, 4);
    scene.add(key);
    scene.add(new THREE.AmbientLight(0xffffff, 0.25));

    // ── Size: the whole pole (about 4 units tall) fills the canvas height, or its width on a narrow canvas.
    const fit = () => {
      const w = canvas.clientWidth || 1;
      const h = canvas.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const needH = Math.max(4.2, 1.9 / camera.aspect);
      camera.position.set(0, 0, needH / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    };
    fit();
    const ro = new ResizeObserver(() => {
      fit();
      if (still) renderer.render(scene, camera);
    });
    ro.observe(canvas);

    // ── Input
    const aim = { x: 0, y: 0 }; // mouse, -1..1
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      aim.x = (e.clientX / window.innerWidth) * 2 - 1;
      aim.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    let spinVel = 0;
    let dragX: number | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      dragX = e.clientX;
    };
    const onDrag = (e: PointerEvent) => {
      if (dragX === null) return;
      spinVel = (e.clientX - dragX) * 0.012;
      spin.rotation.y += spinVel;
      dragX = e.clientX;
    };
    const onUp = () => {
      dragX = null;
    };
    let lastScroll = window.scrollY;
    let scrollBoost = 0;
    const onScroll = () => {
      scrollBoost = Math.min(4, scrollBoost + Math.abs(window.scrollY - lastScroll) * 0.02);
      lastScroll = window.scrollY;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onDrag);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("scroll", onScroll, { passive: true });
    const onSnapshot = () => renderer.render(scene, camera);
    window.addEventListener("crias:snapshot", onSnapshot);

    // ── Loop: only while on screen and the tab is visible.
    let raf = 0;
    let onScreen = true;
    let last = 0;
    let enterT = -1; // seconds since the entrance started
    const minStep = fine ? 1 / 62 : 1 / 31; // at most 60 frames a second (also on 120/144 Hz screens), about 30 on phones
    const tick = (now: number) => {
      raf = 0;
      if (last && (now - last) / 1000 < minStep) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      const t = now / 1000;
      if (playRef.current && enterT < 0) enterT = 0;
      if (enterT >= 0) enterT += dt;
      const e = enterT < 0 ? 0 : Math.min(1, enterT / 1.1);
      const ease = 1 - Math.pow(1 - e, 4);
      pole.position.y = (1 - ease) * 4.5;
      pole.rotation.y = (1 - ease) * -2.4;
      // stripes run (faster while the page scrolls)
      scrollBoost *= Math.pow(0.04, dt);
      stripes.offset.y -= dt * (0.28 + scrollBoost * 0.6);
      // lean toward the mouse, or a slow sway on touch screens
      const tx = fine ? aim.y * 0.16 : Math.sin(t * 0.7) * 0.05;
      const tz = (fine ? -aim.x * 0.2 : Math.sin(t * 0.5) * 0.06) - 0.08;
      tilt.rotation.x += (tx - tilt.rotation.x) * Math.min(1, dt * 4);
      tilt.rotation.z += (tz - tilt.rotation.z) * Math.min(1, dt * 4);
      if (dragX === null) {
        spinVel *= Math.pow(0.08, dt);
        spin.rotation.y += spinVel + dt * 0.25;
      }
      renderer.render(scene, camera);
      if (onScreen && !document.hidden) raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (!raf && onScreen && !document.hidden) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = !!entry?.isIntersecting;
      if (onScreen && !still) start();
    });
    const onVisibility = () => {
      if (!still) start();
    };

    if (still) {
      tilt.rotation.z = -0.08;
      renderer.render(scene, camera);
    } else {
      io.observe(canvas);
      document.addEventListener("visibilitychange", onVisibility);
      start();
    }

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onDrag);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("crias:snapshot", onSnapshot);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      [chrome, dark, core.material, glass.material].forEach((m) => (m as THREE.Material).dispose());
      stripes.dispose();
      envTex.dispose();
      pmrem.dispose();
      room.dispose();
      renderer.dispose();
    };
  }, [onFail]);

  return <canvas ref={canvasRef} className={cn("block size-full touch-pan-y", className)} aria-hidden="true" />;
}
