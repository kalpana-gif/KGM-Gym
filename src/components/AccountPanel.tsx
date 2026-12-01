import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Cloud, Download, LogOut, Trash2, RefreshCw, Mail, Check, ShieldCheck, Smartphone, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context';
import { Modal } from './ui';
import DotSpinner from './DotSpinner';
import BusyIndicator from './BusyIndicator';
import { authenticatedRequest, cloudConfigured, supabase } from '../lib/cloud';
import { clearOwner, dismissConflict, records, save } from '../lib/db';
import { inboxLink, readSignInRequest, signInError, storeSignInRequest, type SignInRequest } from '../lib/account';
import { total } from '../lib/calories';
import type { Meal } from '../types';

export default function AccountPanel({ close, rotateGuest, authError = '' }: { close: () => void; guestOwner: string; rotateGuest: () => void; authError?: string }) {
  const a = useApp();
  const reduce = useReducedMotion();
  const [request,setRequest] = useState<SignInRequest | null>(() => authError ? null : readSignInRequest());
  const [email,setEmail] = useState(() => readSignInRequest()?.email ?? '');
  const [sending,setSending] = useState(false);
  const [retryAt,setRetryAt] = useState(() => readSignInRequest()?.retryAt ?? 0);
  const [now,setNow] = useState(Date.now);
  const [confirmation,setConfirmation] = useState('');
  const [accountEmail,setAccountEmail] = useState('');
  const sendingRef = useRef(false);
  const errorToast = useRef<ReturnType<typeof a.notify.error> | undefined>(undefined);
  const emailStepRef = useRef<HTMLHeadingElement>(null);
  const loggedIn = a.owner.startsWith('user:');
  const cloudBusy = a.syncState.status === 'checking' || a.syncState.status === 'syncing';
  const syncFailed = a.syncState.status === 'error' || a.syncState.status === 'conflict';
  const remaining = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const mailbox = inboxLink(request?.email ?? email);
  useEffect(() => { if (authError) errorToast.current = a.notify.error(authError); }, [authError, a.notify]);
  useEffect(() => {
    if (retryAt <= Date.now()) return;
    const timer = window.setInterval(() => {
      const time = Date.now(); setNow(time);
      if (time >= retryAt) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  useEffect(() => {
    if (request) emailStepRef.current?.focus();
  }, [request]);
  useEffect(() => {
    let active = true;
    if (loggedIn) void supabase?.auth.getSession().then(({ data }) => {
      if (active) setAccountEmail(data.session?.user.email ?? '');
    });
    return () => { active = false; };
  }, [a.owner, loggedIn]);
  const sendLink = async () => {
    if (sendingRef.current || Date.now() < retryAt || !supabase) return;
    if (!navigator.onLine) {
      errorToast.current = a.notify.warning('You’re offline. Connect to the internet to receive a sign-in link. Your diary still works here.');
      return;
    }
    sendingRef.current = true; setSending(true);
    if (errorToast.current !== undefined) { a.notify.dismiss(errorToast.current);errorToast.current = undefined; }
    try {
      const address = email.trim();
      const { error: sendError } = await supabase.auth.signInWithOtp({
        email: address, options: { emailRedirectTo: window.location.origin },
      });
      if (sendError) throw sendError;
      const sentAt = Date.now();
      const next = { email: address, sentAt, retryAt: sentAt + 60000 };
      storeSignInRequest(next); setRequest(next); setRetryAt(next.retryAt); setNow(sentAt);
      a.notify.success('Sign-in link sent. Check your email to continue.');
    } catch (sendError) {
      if ((sendError as { status?: number }).status === 429) {
        const time = Date.now(); setRetryAt(time + 60000); setNow(time);
      }
      errorToast.current = a.notify.error(signInError(sendError));
    } finally { sendingRef.current = false; setSending(false); }
  };
  const download = (name: string, content: string, mime: string) => {
    const url = URL.createObjectURL(new Blob([content],{ type:mime }));
    const el = document.createElement('a'); el.href=url; el.download=name; el.click(); window.setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  return <Modal title={loggedIn ? 'Your account & data' : 'Save your progress'} close={close} busy={sending}
    activity={sending ? <BusyIndicator title="Sending your sign-in link…" detail="Keep this window open while we contact your email provider." /> : undefined}>
    <div className="account-flow">
      <div className="account-status"><span className="account-symbol">{loggedIn ? <ShieldCheck size={25}/> : <Smartphone size={25}/>}</span><div><strong>{loggedIn ? 'Your account is connected' : 'Your diary is safe on this device'}</strong><p>{loggedIn ? accountEmail || 'Private cloud backup is available.' : 'Sign in to keep it with you across devices.'}</p></div><span className="account-badge">{loggedIn ? 'Connected' : 'Guest'}</span></div>
      {!loggedIn && cloudConfigured && <>
        <ol className="account-steps" aria-label="Connect your account">
          {['Your email', 'Verify email', 'Auto sync'].map((label,index) => <li key={label} className={index === (request ? 1 : 0) ? 'current' : index === 0 && request ? 'complete' : ''} aria-current={index === (request ? 1 : 0) ? 'step' : undefined}><span>{index === 0 && request ? <Check size={13}/> : index + 1}</span>{label}</li>)}
        </ol>
        <AnimatePresence mode="wait" initial={false}>
          <motion.section key={request ? 'email-sent' : 'email-form'} className="account-connect" initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : .16 }} onAnimationComplete={() => { if (request) emailStepRef.current?.focus(); }}>
            {request ? <>
              <span className="account-mail-art" aria-hidden="true"><Mail size={32}/><span><Check size={14}/></span></span>
              <h3 ref={emailStepRef} tabIndex={-1}>Check your email</h3>
              <p>We sent a sign-in link to <strong className="account-email">{request.email}</strong></p>
              <div className="account-email-guide"><span>1</span><p>Open the newest email from <strong>Supabase Auth</strong>.</p><span>2</span><p>Tap <strong>Confirm email address</strong> or the sign-in link. KGM-FIT will connect your account and sync your saved diary automatically.</p></div>
              <p className="fineprint">Open the link in this browser to include this device’s saved diary. Check Spam or Junk if the email hasn’t arrived.</p>
              {mailbox && <a className="btn primary full" href={mailbox.url} target="_blank" rel="noopener noreferrer"><Mail size={17}/>{mailbox.label}<ArrowUpRight size={17}/></a>}
              <div className="account-resend"><button className="text-btn" disabled={sending || remaining > 0} onClick={() => void sendLink()}>{sending && <DotSpinner compact/>}{sending ? 'Sending…' : remaining ? `Resend in ${remaining}s` : 'Send a new link'}</button><button className="text-btn" disabled={sending} onClick={() => { setRequest(null); storeSignInRequest(null); }}>Use a different email</button></div>
            </> : <>
              <h3>A small step. A safer diary.</h3><p>Keep your meals, workouts and progress together. Sign in or create an account with your email.</p>
              <form onSubmit={e => { e.preventDefault(); void sendLink(); }}>
                <label>Email address<input type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} disabled={sending} aria-describedby="account-email-help"/></label>
                <p id="account-email-help" className="fineprint">We’ll email you a secure sign-in link. No password to remember.</p>
                <button className="btn primary full" disabled={sending || remaining > 0}>{sending ? <DotSpinner compact/> : <Mail size={17}/>} {sending ? 'Sending your link…' : remaining ? `Try again in ${remaining}s` : 'Continue with email'}</button>
              </form>
            </>}
          </motion.section>
        </AnimatePresence>
        <div className="account-trust"><ShieldCheck size={15}/><span>After email verification, your saved meals, workouts and progress sync automatically to your private Supabase account.</span></div>
      </>}
      {!cloudConfigured && <div className="notice"><strong>Cloud backup isn’t available yet.</strong><p>You can keep using your diary on this device and download a backup below.</p></div>}
      {loggedIn && <>
        <section className="account-sync"><div><Cloud size={22}/><div><h3>Automatic cloud sync</h3><p>Your diary is stored in Supabase and kept up to date across your signed-in devices.</p><p>{a.syncState.pending > 0 ? `${a.syncState.pending} ${a.syncState.pending === 1 ? 'change waiting' : 'changes waiting'} to sync` : cloudBusy ? 'Verifying and synchronizing your diary…' : 'New entries sync automatically when online.'}</p></div></div>
          <p className={`account-sync-message ${a.syncState.status === 'synced' ? 'done' : syncFailed ? 'error' : ''}`} role={syncFailed ? undefined : 'status'}>{a.syncState.status === 'synced' && <CheckCircle2 size={17}/>} {a.syncState.message}</p>
          {a.syncState.lastSyncedAt && <p className="fineprint">Last successful sync: {new Date(a.syncState.lastSyncedAt).toLocaleString('en-GB', { timeZone: a.profile.timezone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>}
          <button className="btn secondary full" disabled={cloudBusy} onClick={() => void a.syncNow()}>{cloudBusy ? <DotSpinner compact/> : <RefreshCw size={17}/>}{cloudBusy ? 'Syncing…' : 'Sync now'}</button>
          <p className="fineprint">You stay signed in when you close or reopen the app. Your session renews automatically. Offline edits wait safely on this device and upload after reconnecting. The app checks for changes from your other devices every minute and when you return.</p>
        </section>
        <button className="text-btn account-signout" disabled={cloudBusy} onClick={() => void a.run(async () => {
          const { error: signOutError } = await supabase!.auth.signOut({ scope:'local' });
          if (signOutError) throw signOutError;
          close();
        },'Signed out. Unsynced entries will resume when you sign in to this account again.')}><LogOut size={16}/>Sign out</button>
      </>}
      {!loggedIn && <button className="text-btn account-guest" onClick={close}>Continue on this device</button>}
    </div>
    {a.conflicts.length > 0 && <div className="warning"><h3>Conflicting edits need review</h3><p>The server version is active. Your local version is preserved below.</p>{a.conflicts.map(c => <div key={c.id}><p>{c.record.entity} · {c.record.modifiedAt}</p><details><summary>Compare versions</summary><p>Local: {JSON.stringify(c.record.data)}</p><p>Server: {JSON.stringify(c.remote.data)}</p></details><div className="button-row"><button className="btn secondary" onClick={() => void a.run(async () => { await save(a.owner,c.record.entity,c.record.data,c.record.id,c.record.deleted); await dismissConflict(c.id); },'Your local version is queued as a new change.')} >Restore my local edit</button><button className="text-btn" onClick={() => void a.run(() => dismissConflict(c.id),'Server version kept.')} >Keep server version</button></div></div>)}</div>}
    <details className="details account-downloads"><summary><span><Download size={18}/>Download a backup</span></summary><p>Keep a copy of your diary or open your meal history in a spreadsheet.</p><div className="button-row"><button className="btn secondary" onClick={() => void a.run(async () => { const all = await records(a.owner,undefined,true); download('kgm-fit-export.json',JSON.stringify({ version:1,exportedAt:new Date().toISOString(),records:all },null,2),'application/json'); },'Your diary backup was downloaded.')}><Download size={16} />Export JSON</button><button className="btn secondary" onClick={() => void a.run(async () => {
      const escape = (s: unknown) => `"${String(s).replace(/"/g,'""')}"`;
      const rows = a.rows.filter(r => r.entity === 'meal_logs').map(r => { const m=r.data as Meal; const n=total(m.items); return [m.date,m.slot,m.name,n.kcal.toFixed(1),n.protein.toFixed(1),n.carbs.toFixed(1),n.fat.toFixed(1)].map(escape).join(','); });
      download('kgm-fit-meals.csv',['date,meal,name,kcal,protein_g,carbs_g,fat_g',...rows].join('\n'),'text/csv');
    },'Your meal history was downloaded.')}><Download size={16} />Export meals CSV</button></div>
    <p className="fineprint">Clearing browser storage can remove device entries. JSON backups may include local photo drafts; keep your downloaded files private.</p></details>
    {loggedIn && <details className="details"><summary>Manage cloud photos</summary><p>Remove any meal photos you chose to retain in your account.</p><button className="btn danger full" onClick={() => void a.run(async () => {
      while (true) {
        const { data,error }=await supabase!.storage.from('meal-photos').list(a.owner.slice(5),{ limit:100 });
        if (error) throw error; if (!data?.length) break;
        const { error: removeError }=await supabase!.storage.from('meal-photos').remove(data.map(f=>`${a.owner.slice(5)}/${f.name}`));
        if (removeError) throw removeError;
      }
    },'All retained cloud meal photos were deleted.')}><Trash2 size={16} />Delete retained cloud photos</button></details>}
    <details className="details"><summary>Delete {loggedIn ? 'account and all data' : 'this guest diary'}</summary><p>This removes {loggedIn ? 'your account, cloud records, retained cloud photos and this account’s local cache' : 'this guest diary, drafts and local records'}. Export anything you want to keep first.</p><label>Type DELETE to confirm<input value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label><button className="btn danger full" disabled={confirmation !== 'DELETE'} onClick={() => void a.run(async () => {
      if (loggedIn) { await authenticatedRequest('/api/delete-account',{ confirm:'DELETE' }); await supabase!.auth.signOut({ scope:'local' }); }
      await clearOwner(a.owner); rotateGuest(); close();
    }, 'Data deletion completed.')}><Trash2 size={16} />Permanently delete</button></details>
  </Modal>;
}
