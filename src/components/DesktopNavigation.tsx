import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '../context';

export default function DesktopNavigation({ page, items }: {
  page: string; items: { key: string; label: string; icon: LucideIcon }[];
}) {
  const { navigate } = useApp();
  const reduce = useReducedMotion();
  const transition = reduce ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 380, damping: 34, mass: .8 };
  return <LayoutGroup id="sidebar-navigation">
    <motion.nav layoutRoot layoutScroll aria-label="Main navigation">
      {items.map(({ key, label, icon: Icon }) => {
        const active = page === key;
        return <motion.button type="button" key={key} className={active ? 'active' : ''}
          aria-current={active ? 'page' : undefined}
          whileTap={reduce ? undefined : { scale: .985 }}
          onClick={() => navigate(key)}>
          {active && (reduce ? <span className="nav-highlight" aria-hidden="true" />
            : <motion.span className="nav-highlight" aria-hidden="true" layoutId="selection"
              initial={false} transition={transition} style={{ borderRadius: 14 }} />)}
          <motion.span className="sidebar-nav-icon" initial={false}
            animate={{ x: active && !reduce ? 2 : 0 }} transition={transition}>
            <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
          </motion.span>
          <span className="sidebar-nav-label">{label}</span>
          <motion.i aria-hidden="true" initial={false} animate={{ scale: active ? 1 : 0, opacity: active ? 1 : 0 }}
            transition={reduce ? { duration: 0 } : { duration: .18 }} />
        </motion.button>;
      })}
    </motion.nav>
  </LayoutGroup>;
}
