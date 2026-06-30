import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

const PARTICLE_HUES = [210, 220, 230, 260, 280];

const randomBetween = (a, b) => a + Math.random() * (b - a);

const createNeuralParticle = ({ width, height, speed }) => {
  const particle = {};
  resetNeuralParticle(particle, { width, height, speed });
  return particle;
};

const resetNeuralParticle = (particle, { width, height, speed }) => {
  particle.x = randomBetween(0, width);
  particle.y = randomBetween(0, height);
  particle.z = randomBetween(0.15, 1);
  particle.vx = (Math.random() - 0.5) * speed * particle.z;
  particle.vy = (Math.random() - 0.5) * speed * particle.z;
  particle.baseR = randomBetween(1.5, 4) * particle.z;
  particle.r = particle.baseR;
  particle.alpha = randomBetween(0.3, 0.9) * particle.z;
  particle.pulse = randomBetween(0, Math.PI * 2);
  particle.pulseSpeed = randomBetween(0.008, 0.022);
  particle.hue = PARTICLE_HUES[Math.floor(Math.random() * PARTICLE_HUES.length)];
  particle.sat = randomBetween(70, 100);
  particle.lit = randomBetween(60, 85);
};

const repelParticleFromMouse = ({ particle, mouse, mouseRadius, mouseForce }) => {
  const dx = particle.x - mouse.x;
  const dy = particle.y - mouse.y;
  const dist = Math.sqrt(dx * dx + dy * dy);

  if (dist >= mouseRadius || dist <= 0) {
    return;
  }

  const force = (mouseRadius - dist) / mouseRadius;
  particle.x += (dx / dist) * force * mouseForce * 22 * particle.z;
  particle.y += (dy / dist) * force * mouseForce * 22 * particle.z;
};

const wrapParticleBounds = ({ particle, width, height }) => {
  if (particle.x < -50) particle.x = width + 50;
  if (particle.x > width + 50) particle.x = -50;
  if (particle.y < -50) particle.y = height + 50;
  if (particle.y > height + 50) particle.y = -50;
};

const updateNeuralParticle = ({ particle, mouse, mouseRadius, mouseForce, width, height }) => {
  particle.pulse += particle.pulseSpeed;
  const pf = Math.sin(particle.pulse) * 0.4;

  repelParticleFromMouse({ particle, mouse, mouseRadius, mouseForce });

  particle.x += particle.vx;
  particle.y += particle.vy;
  wrapParticleBounds({ particle, width, height });

  particle.r = particle.baseR * (1 + pf * 0.35);
};

const drawNeuralParticle = ({ particle, ctx, offsetX, offsetY, fogStart }) => {
  const px = particle.x + offsetX * particle.z;
  const py = particle.y + offsetY * particle.z;
  const fog = Math.min(1, particle.z / fogStart);
  const a = particle.alpha * fog;

  ctx.beginPath();
  ctx.arc(px, py, particle.r, 0, Math.PI * 2);

  const gradient = ctx.createRadialGradient(px, py, 0, px, py, particle.r * 3.5);
  gradient.addColorStop(0, `hsla(${particle.hue},${particle.sat}%,${particle.lit}%,${a})`);
  gradient.addColorStop(0.4, `hsla(${particle.hue},${particle.sat}%,${particle.lit}%,${a * 0.5})`);
  gradient.addColorStop(1, `hsla(${particle.hue},${particle.sat}%,${particle.lit}%,0)`);
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(px, py, particle.r * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = `hsla(${particle.hue},100%,92%,${a * 0.9})`;
  ctx.fill();
};

export default function NeuralBackground({ className }) {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }

    const ctx = canvas.getContext('2d');
    const mouse = { x: -9999, y: -9999 };
    const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
    let width = canvas.clientWidth;
    let height = canvas.clientHeight;

    const PARTICLE_COUNT = 110;
    const CONNECT_DIST = 160;
    const MOUSE_RADIUS = 180;
    const MOUSE_FORCE = 0.035;
    const SPEED = 0.38;
    const FOG_START = 0.25;
    const particles = [];

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      width = rect.width || window.innerWidth;
      height = rect.height || window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handleMouseMove = (event) => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      parallax.tx = (event.clientX / window.innerWidth - 0.5) * 18;
      parallax.ty = (event.clientY / window.innerHeight - 0.5) * 12;
    };

    const handleMouseLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseleave', handleMouseLeave);
    resize();

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      particles.push(createNeuralParticle({ width, height, speed: SPEED }));
    }

    const drawConnections = (offsetX, offsetY) => {
      for (let i = 0; i < particles.length; i += 1) {
        const a = particles[i];
        const ax = a.x + offsetX * a.z;
        const ay = a.y + offsetY * a.z;

        for (let j = i + 1; j < particles.length; j += 1) {
          const b = particles[j];
          const bx = b.x + offsetX * b.z;
          const by = b.y + offsetY * b.z;

          const dx = ax - bx;
          const dy = ay - by;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance > CONNECT_DIST) continue;

          const t = 1 - distance / CONNECT_DIST;
          const depthA = Math.min(1, a.z / FOG_START);
          const depthB = Math.min(1, b.z / FOG_START);
          const alpha = t * 0.55 * Math.min(depthA, depthB);

          const midX = (ax + bx) / 2;
          const midY = (ay + by) / 2;
          const mouseDist = Math.sqrt((midX - mouse.x) ** 2 + (midY - mouse.y) ** 2);
          const boost = mouseDist < MOUSE_RADIUS ? 1 + (1 - mouseDist / MOUSE_RADIUS) * 1.6 : 1;

          const avgHue = (a.hue + b.hue) / 2;
          const gradient = ctx.createLinearGradient(ax, ay, bx, by);
          gradient.addColorStop(0, `hsla(${a.hue},90%,70%,${alpha * boost})`);
          gradient.addColorStop(0.5, `hsla(${avgHue},90%,72%,${alpha * boost * 1.2})`);
          gradient.addColorStop(1, `hsla(${b.hue},90%,70%,${alpha * boost})`);

          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.strokeStyle = gradient;
          ctx.lineWidth = t * 1.4 * Math.min(a.z, b.z);
          ctx.stroke();
        }
      }
    };

    const drawBackground = () => {
      const bg = ctx.createRadialGradient(
        width * 0.3,
        height * 0.4,
        0,
        width * 0.3,
        height * 0.4,
        width * 0.85
      );
      bg.addColorStop(0, '#0F1835');
      bg.addColorStop(0.5, '#0A0F1E');
      bg.addColorStop(1, '#060A14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const blobs = [
        { x: width * 0.15, y: height * 0.2, r: 300, h: 220, a: 0.07 },
        { x: width * 0.45, y: height * 0.7, r: 250, h: 260, a: 0.06 },
        { x: width * 0.1, y: height * 0.8, r: 180, h: 200, a: 0.04 },
      ];

      blobs.forEach((blob) => {
        const gradient = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
        gradient.addColorStop(0, `hsla(${blob.h},80%,55%,${blob.a})`);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
      });

      const fog = ctx.createLinearGradient(width * 0.55, 0, width, 0);
      fog.addColorStop(0, 'transparent');
      fog.addColorStop(1, 'rgba(10,15,30,0.35)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, width, height);
    };

    const animate = () => {
      animationRef.current = window.requestAnimationFrame(animate);
      parallax.x += (parallax.tx - parallax.x) * 0.06;
      parallax.y += (parallax.ty - parallax.y) * 0.06;

      drawBackground();
      drawConnections(parallax.x, parallax.y);
      particles.forEach((particle) => {
        updateNeuralParticle({
          particle,
          mouse,
          mouseRadius: MOUSE_RADIUS,
          mouseForce: MOUSE_FORCE,
          width,
          height,
        });
        drawNeuralParticle({
          particle,
          ctx,
          offsetX: parallax.x,
          offsetY: parallax.y,
          fogStart: FOG_START,
        });
      });
    };

    animate();

    return () => {
      window.cancelAnimationFrame(animationRef.current);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <div className={cn('relative h-full w-full overflow-hidden bg-[#060A14]', className)}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
        role="img"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060A14]/60 via-transparent to-transparent" />
    </div>
  );
}
