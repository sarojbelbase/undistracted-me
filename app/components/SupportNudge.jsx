/**
 * SupportNudge: mounted once in App.jsx. Shows the support dialog when the store
 * says so. Nothing else renders it: call `triggerSupportNudge(reason)` instead.
 */
import { useSupportStore } from '../store/useSupportStore';
import { SupportDialog } from './SupportDialog';

export function SupportNudge() {
  const open = useSupportStore((s) => s.open);
  const dismiss = useSupportStore((s) => s.dismiss);
  return <SupportDialog open={open} onClose={dismiss} />;
}

export default SupportNudge;
