import CoolIcon from '../components/CoolIcon';
import { iconText as __iconText } from "../components/IconText";import { motion } from 'framer-motion';
import './Credits.css';
import KineticText from '../components/KineticText';

const fadeUp = {
  initial: { opacity: 0, y: 26 },
  animate: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.78, ease: [0.16, 1, 0.3, 1], delay }
  })
};

const gridVariants = {
  animate: { transition: { staggerChildren: 0.14, delayChildren: 0.22 } }
};

const cardVariants = {
  initial: { opacity: 0, y: 28, scale: 0.94 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.72, ease: [0.16, 1, 0.3, 1] } }
};

// Public names only, staff emails are never shown to visitors.
const credits = [
{ name: 'JustABacon', role: 'Owner', emoji: '👑', icon: 'crown', tier: 'owner' },
{ name: 'Nemuiito', role: 'Co-Owner', emoji: '👑', icon: 'crown', tier: 'owner' },
{ name: 'Silly Goober', role: 'Admin', emoji: '🎩', icon: 'hammer', tier: 'lead' },
{ name: 'Hellfire', role: 'Admin', emoji: '🔥', icon: 'hammer', tier: 'lead' },
{ name: 'HorrenBalls', role: 'Editor', emoji: '📃', icon: 'tube', tier: 'tester' },
{ name: 'Moonlight', role: 'Editor', emoji: '🌙', icon: 'tube', tier: 'tester' },
{ name: 'Marshadow', role: 'Editor', emoji: '📝', icon: 'tube', tier: 'tester' }];


export default function Credits() {
  return (
    <main id="main-content" className="credits-page">
      <motion.section className="credits-hero" variants={fadeUp} initial="initial" animate="animate">
        <KineticText as="h1" text="Credits" />
        <p>
          The people behind the testing, feedback, and chaos that helped build the Apex WIKI &amp; Values experience.
        </p>
      </motion.section>

      <motion.section className="credits-grid" variants={gridVariants} initial="initial" animate="animate">
        {credits.map((person) =>
        <motion.article key={person.name} className={`credit-card card ${person.tier}`} variants={cardVariants}>
            <div className="credit-avatar-wrap">
              <CreditIcon type={person.icon} />
              <div className="credit-icon-container">{__iconText(person.emoji)}</div>
            </div>
            <h2>{__iconText(person.name)}</h2>
            <div className="credit-role">{person.role}</div>
          </motion.article>
        )}
      </motion.section>
      <p className="credits-icon-attribution">Icons adapted from <a href="https://github.com/krystonschwarze/coolicons" target="_blank" rel="noreferrer">Coolicons</a> by Kryston Schwarze · MIT License.</p>
    </main>);

}

function CreditIcon({ type }) {
  const name = type === 'crown' ? 'sparkles' : type === 'hammer' ? 'activity' : 'stone';
  return <CoolIcon name={name} size={48} className="credit-icon" />;
}
