"use client";

import { useEffect, useRef } from "react";

const width = 320;
const height = 245;
const floor = 212;
const radius = 24;
const duration = 2.34;
const left = 28;
const right = 282;
const touchdown = 258;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const mix = (start: number, end: number, amount: number) => start + (end - start) * amount;
const riseAt = (progress: number) => 159 * 4 * progress * (1 - progress);
const arc = Array.from({ length: 57 }, (_, step) => {
  const progress = step / 56;
  return `${step ? "L" : "M"}${mix(left, touchdown, progress)} ${floor - radius - riseAt(progress)}`;
}).join(" ");

export function CricketJump() {
  const figureRef = useRef<HTMLDivElement>(null);
  const ballRef = useRef<SVGGElement>(null);
  const seamsRef = useRef<SVGGElement>(null);
  const dustRef = useRef<SVGGElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);
  const trailRef = useRef<SVGGElement>(null);
  const flightRef = useRef<SVGPathElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const jump = useRef<() => void>(undefined);

  useEffect(() => {
    const figure = figureRef.current;
    const ball = ballRef.current;
    const seams = seamsRef.current;
    const dust = dustRef.current;
    const shadow = shadowRef.current;
    const trail = trailRef.current;
    const flight = flightRef.current;
    const button = buttonRef.current;
    if (!figure || !ball || !seams || !dust || !shadow || !trail || !flight || !button) return;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let onRight = false;
    let started = false;

    function render(seconds: number) {
      if (!ball || !seams || !dust || !shadow || !flight || !button) return;
      const time = seconds - 0.16;
      const progress = clamp(time / 1.05);
      let x = left;
      let rise = 0;
      if (time >= 0 && time < 1.05) {
        x = mix(left, touchdown, progress);
        rise = riseAt(progress);
      } else if (time >= 1.05 && time < 1.36) {
        const bounce = (time - 1.05) / 0.31;
        x = mix(touchdown, 270, bounce);
        rise = 21 * 4 * bounce * (1 - bounce);
      } else if (time >= 1.36 && time < 1.58) {
        const bounce = (time - 1.36) / 0.22;
        x = mix(270, 275, bounce);
        rise = 7 * 4 * bounce * (1 - bounce);
      } else if (time >= 1.58) {
        x = mix(275, right, 1 - (1 - clamp((time - 1.58) / 0.48)) ** 3);
      }
      const impact = clamp((time - 1.035) / 0.27);
      const squash = 0.105 * Math.exp(-(((time - 1.05) / 0.027) ** 2));
      const centerX = onRight ? width - 10 - x : x;
      const centerY = floor - radius * (1 - squash) - rise;
      ball.setAttribute("transform", `translate(${centerX} ${centerY}) scale(${1 + squash * 0.46} ${1 - squash})`);
      seams.setAttribute("transform", `rotate(${(centerX - left) * 1.56})`);
      shadow.setAttribute("cx", String(centerX));
      shadow.setAttribute("opacity", String(0.18 - rise * 0.001));
      dust.style.opacity = String(Math.sin(impact * Math.PI) * (1 - impact));
      flight.style.opacity = String(progress > 0 ? 0.72 * (1 - clamp((time - 1.05) / 0.46)) : 0);
      flight.style.strokeDasharray = `${progress} 1`;
      button.style.left = `${centerX / width * 100}%`;
      button.style.top = `${centerY / height * 100}%`;
    }

    function finish() {
      render(duration);
      onRight = !onRight;
      frame = 0;
      button?.removeAttribute("aria-disabled");
    }

    function play() {
      if (frame || !button || !trail) return;
      started = true;
      trail.setAttribute("transform", onRight ? "translate(310 0) scale(-1 1)" : "");
      if (reduced.matches) {
        finish();
        return;
      }
      button.setAttribute("aria-disabled", "true");
      let start: number | undefined;
      function step(now: number) {
        start ??= now;
        const seconds = (now - start) / 1000;
        if (seconds >= duration) finish();
        else {
          render(seconds);
          frame = requestAnimationFrame(step);
        }
      }
      frame = requestAnimationFrame(step);
    }

    function updateMotion() {
      if (!reduced.matches || !frame) return;
      cancelAnimationFrame(frame);
      finish();
    }

    jump.current = play;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting || started) return;
      if (!reduced.matches) play();
      observer.disconnect();
    }, { threshold: 0.6 });
    observer.observe(figure);
    reduced.addEventListener("change", updateMotion);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      jump.current = undefined;
      reduced.removeEventListener("change", updateMotion);
    };
  }, []);

  return (
    <div className="lp-cricket" ref={figureRef}>
      <svg className="lp-art" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <path d="M14 212H307 M127 212V105M155 212V105M183 212V105M121 105H154M157 105H189" />
        <g ref={trailRef}>
          <path className="lp-art-path" d={arc} />
          <path ref={flightRef} className="lp-cricket-flight" d={arc} pathLength={1} />
          <g ref={dustRef} className="lp-cricket-dust" transform={`translate(${touchdown} 209)`}>
            <path d="M-6 -4l-6 -5M1 -6l1 -8M8 -3l8 -3" />
          </g>
        </g>
        <ellipse ref={shadowRef} className="lp-cricket-shadow" cx={left} cy={floor} rx={17} ry={2} opacity={0.18} />
        <g ref={ballRef} className="lp-cricket-ball" transform={`translate(${left} ${floor - radius})`}>
          <g ref={seamsRef}>
            <circle r={radius} />
            <path d="M-11 -21C-3 -10 -3 10 -11 21 M11 -21C3 -10 3 10 11 21" />
            <path className="lp-cricket-stitch" d="M-8 -21C0 -10 0 10 -8 21 M8 -21C0 -10 0 10 8 21" />
          </g>
        </g>
      </svg>
      <button ref={buttonRef} type="button" className="lp-cricket-trigger" title="Jump the ball over the stumps"
        aria-label="Jump the ball over the stumps"
        style={{ left: `${left / width * 100}%`, top: `${(floor - radius) / height * 100}%` }}
        onClick={() => jump.current?.()} />
    </div>
  );
}
