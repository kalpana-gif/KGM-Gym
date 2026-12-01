import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, CircleAlert, Info, TriangleAlert, X } from 'lucide-react';
import { cssTransition, ToastContainer, type CloseButtonProps, type IconProps } from 'react-toastify';
import DotSpinner from './DotSpinner';
import 'react-toastify/dist/ReactToastify.css';
import './Notifications.css';

const transition = cssTransition({
  enter: 'notification-enter', exit: 'notification-exit', collapseDuration: 180,
});

function NotificationIcon({ type, isLoading }: IconProps) {
  if (isLoading) return <DotSpinner compact />;
  const Icon = type === 'success' ? CheckCircle2 : type === 'error' ? CircleAlert : type === 'warning' ? TriangleAlert : Info;
  return <Icon size={18} aria-hidden="true" />;
}

function CloseNotification({ closeToast }: CloseButtonProps) {
  return <button type="button" className="notification-close" aria-label="Dismiss message" onClick={closeToast}>
    <X size={15} aria-hidden="true" />
  </button>;
}

export default function Notifications() {
  const [host] = useState(() => {
    const element = document.createElement('div');
    element.className = 'notification-host';
    if ('showPopover' in element) element.setAttribute('popover', 'manual');
    return element;
  });
  useEffect(() => {
    let footer: Element | null = null;
    const resize = new ResizeObserver(() => position());
    const position = () => {
      // Keep the host in the dialog for keyboard access. A manual popover places it
      // above the dialog's transforms so the screen corner stays the positioning origin.
      const dialog = Array.from(document.querySelectorAll('dialog[open]')).at(-1);
      const parent = dialog ?? document.body;
      if (host.parentElement !== parent) parent.appendChild(host);
      if (host.hasAttribute('popover') && !host.matches(':popover-open')) host.showPopover();
      host.dataset.dialog = String(Boolean(dialog));
      const nextFooter = dialog?.querySelector('.profile-footer') ?? null;
      if (nextFooter !== footer) {
        resize.disconnect(); footer = nextFooter;
        if (footer) resize.observe(footer);
      }
      host.style.setProperty('--notification-offset', `${footer ? innerHeight - footer.getBoundingClientRect().top + 12 : 16}px`);
    };
    position();
    const observer = new MutationObserver(position);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    window.addEventListener('resize', position);
    return () => { observer.disconnect(); resize.disconnect(); window.removeEventListener('resize', position); host.remove(); };
  }, [host]);
  return createPortal(<ToastContainer className="app-notifications" toastClassName="app-toast"
    position="bottom-right" theme="dark" autoClose={5000} limit={2} hideProgressBar
    closeOnClick={false} pauseOnHover pauseOnFocusLoss draggable={false}
    icon={NotificationIcon} closeButton={CloseNotification} transition={transition}
    aria-label="Notifications" />, host);
}
