import { useLocation } from 'react-router-dom';
import '../styles/catalog-pages.css';
import useMotionPreference from '../hooks/useMotionPreference';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { loadUXSettings } from '../utils/uxSettings';

function buildVariants(variant, animSpeed) {
  const speed = animSpeed <= 0 ? 1 : Math.max(0.25, animSpeed);
  const enterDur = (variant === 'detail' ? 0.44 : 0.36) / speed;
  const exitDur = 0.22 / speed;
  return {
    initial: { opacity: 0, y: variant === 'detail' ? 18 : 14, scale: 0.985 },
    animate: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: enterDur,
        ease: [0.16, 1, 0.3, 1],
        staggerChildren: 0.06 / speed,
      },
    },
    exit: {
      opacity: 0,
      y: -10,
      scale: 0.99,
      transition: { duration: exitDur, ease: [0.4, 0, 1, 1] },
    },
  };
}

export default function AnimatedPage({ children, variant = 'default' }) {
  const { pathname } = useLocation();
  const catalogSection = pathname === '/wiki' || pathname.startsWith('/wiki/') ? 'wiki' : pathname === '/values' || pathname.startsWith('/values/') ? 'values' : undefined;
  const motionAllowed = useMotionPreference();
  const [animSpeed, setAnimSpeed] = useState(() => Number(loadUXSettings().animSpeed ?? 1));

  useEffect(() => {
    const onUx = (event) => {
      const next = Number(event?.detail?.animSpeed ?? loadUXSettings().animSpeed ?? 1);
      setAnimSpeed(Number.isFinite(next) ? next : 1);
    };
    window.addEventListener('apex-ux-updated', onUx);
    return () => window.removeEventListener('apex-ux-updated', onUx);
  }, []);

  return (
    <motion.div
      className="apex-animated-page"
      data-catalog-section={catalogSection}
      variants={buildVariants(variant, animSpeed)}
      initial={motionAllowed ? 'initial' : false}
      animate={motionAllowed ? 'animate' : { opacity: 1, y: 0, scale: 1 }}
      exit={motionAllowed ? 'exit' : { opacity: 1, y: 0, scale: 1, transition: { duration: 0 } }}
      style={{ transformOrigin: 'center top', width: '100%' }}
    >
      <div className="apex-route-sweep" aria-hidden="true" />
      {children}
    </motion.div>
  );
}
