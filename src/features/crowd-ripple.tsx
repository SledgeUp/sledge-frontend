"use client";

import { useEffect, useRef } from "react";

const palettes = {
  dark: ["rgba(163,166,158,.16)", "rgba(163,166,158,.30)", "rgba(92,174,149,.48)", "rgba(199,145,112,.41)"],
  light: ["rgba(57,66,65,.13)", "rgba(57,66,65,.25)", "rgba(32,106,91,.40)", "rgba(148,81,56,.34)"],
} as const;

const introDuration = 3.8;
const rippleRadius = 210;

export function CrowdRipple() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const hero = canvas?.parentElement;
    const context = canvas?.getContext("2d");
    if (!canvas || !hero || !context) return;

    const root = document.documentElement;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const systemDark = matchMedia("(prefers-color-scheme: dark)");
    let palette: (typeof palettes)[keyof typeof palettes] = palettes.dark;
    let bounds: DOMRect | undefined;
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastFrame: number | undefined;
    let elapsed = 0;
    let visible = false;
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, strength: 0 };

    function paint() {
      if (!context || !width || !height) return;
      context.clearRect(0, 0, width, height);
      const dots = [new Path2D(), new Path2D(), new Path2D(), new Path2D()] as const;
      const step = width < 620 ? 14 : 17;
      const drift = Math.min(elapsed, introDuration);
      // Ease the opening wave to rest. A pointer can wake the field again.
      const phase = drift - drift * drift / (2 * introDuration);
      for (let row = 0, y = -16; y < height + 25; row++, y += step) {
        for (let x = -16; x < width + 25; x += step) {
          const ux = x / width;
          const uy = y / height;
          const distance = pointer.strength ? Math.hypot(x - pointer.x, y - pointer.y) : rippleRadius;
          const impulse = Math.sin(distance * 0.049 - elapsed * 2.4)
            * Math.max(0, 1 - distance / rippleRadius) * pointer.strength;
          const swell = Math.sin(ux * 7.3 + uy * 5.2 - phase * 0.58)
            + 0.62 * Math.sin(ux * 13 - uy * 6.5 + phase * 0.48);
          const ridge = Math.sin(ux * 4.5 - uy * 9 + swell * 1.48);
          const radius = 0.57 + 1.18 * Math.pow((ridge + 1) / 2, 2.4) + 0.45 * Math.abs(impulse);
          const dx = x + (row % 2) * step * 0.5 + 6 * swell;
          const dy = y + 7 * swell + 13 * impulse;
          const dot = dots[ridge < -0.4 ? 0 : ridge > 0.63 ? (ux < 0.6 ? 2 : 3) : 1];
          dot.moveTo(dx + radius, dy);
          dot.arc(dx, dy, radius, 0, Math.PI * 2);
        }
      }
      for (const index of [0, 1, 2, 3] as const) {
        context.fillStyle = palette[index];
        context.fill(dots[index]);
      }
    }

    function schedule() {
      if (!frame && visible && !document.hidden && !reducedMotion.matches) {
        frame = requestAnimationFrame(animate);
      }
    }

    function animate(now: number) {
      frame = 0;
      const delta = lastFrame === undefined ? 0 : Math.min((now - lastFrame) / 1000, 0.045);
      lastFrame = now;
      elapsed += delta;
      const follow = 1 - Math.exp(-delta * 9);
      pointer.x += (pointer.targetX - pointer.x) * follow;
      pointer.y += (pointer.targetY - pointer.y) * follow;
      pointer.strength *= Math.exp(-delta * 3.6);
      if (pointer.strength < 0.012) pointer.strength = 0;
      paint();
      if (elapsed < introDuration || pointer.strength) schedule();
      else lastFrame = undefined;
    }

    function updateMotion() {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = undefined;
      if (reducedMotion.matches) {
        elapsed = 0;
        pointer.strength = 0;
      }
      if (visible && !document.hidden) {
        paint();
        if (elapsed < introDuration || pointer.strength) schedule();
      }
    }

    function resize() {
      if (!hero || !canvas || !context) return;
      bounds = hero.getBoundingClientRect();
      ({ width, height } = bounds);
      if (!width || !height) return;
      const density = Math.min(window.devicePixelRatio || 1, 1.65);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      paint();
    }

    function updateTheme() {
      const explicit = root.dataset.theme;
      palette = (explicit ? explicit === "dark" : systemDark.matches) ? palettes.dark : palettes.light;
      if (visible) paint();
    }

    function move(event: PointerEvent) {
      if (!hero || event.pointerType === "touch" || reducedMotion.matches) return;
      bounds ??= hero.getBoundingClientRect();
      pointer.targetX = event.clientX - bounds.left;
      pointer.targetY = event.clientY - bounds.top;
      if (!pointer.strength) {
        pointer.x = pointer.targetX;
        pointer.y = pointer.targetY;
      }
      pointer.strength = 1;
      schedule();
    }

    function invalidateBounds() {
      bounds = undefined;
    }

    const resizeObserver = new ResizeObserver(resize);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      if (!visible) pointer.strength = 0;
      updateMotion();
    });
    const themeObserver = new MutationObserver(updateTheme);
    updateTheme();
    resize();
    resizeObserver.observe(hero);
    visibilityObserver.observe(hero);
    themeObserver.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    hero.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", invalidateBounds, { passive: true });
    document.addEventListener("visibilitychange", updateMotion);
    reducedMotion.addEventListener("change", updateMotion);
    systemDark.addEventListener("change", updateTheme);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      themeObserver.disconnect();
      hero.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", invalidateBounds);
      document.removeEventListener("visibilitychange", updateMotion);
      reducedMotion.removeEventListener("change", updateMotion);
      systemDark.removeEventListener("change", updateTheme);
    };
  }, []);

  return <canvas ref={canvasRef} className="lp-crowd-ripple" aria-hidden="true" />;
}
