import { Suspense } from 'react';
import { GearFill } from '../icons';
import { DialogShell } from '../components/ui/StepDialog';
import { PanelLoading } from '../components/ui/PanelState';
import { SETTINGS_SUBTITLE } from '../constants/copy';
import { WIDGET_REGISTRY } from './index';
import { WIDGET_ICONS } from './widgetIcons';

/**
 * BaseSettingsModal: a widget's settings dialog. The panel inside returns a
 * `DialogBody` (one page) or `DialogPages` (steps), see ui/StepDialog.jsx.
 *
 * The frame is on screen at once and a lazy panel (see `lazyPanel`) fills it in:
 * its Suspense boundary is in here so a suspension never crosses the portal.
 *
 * Props:
 *   type     - widget type; gives the icon, unless `icon` does
 *   title    - the widget's name
 *   subtitle - one line under it (default "Settings")
 */
export const BaseSettingsModal = ({ type, icon, title = SETTINGS_SUBTITLE, subtitle = SETTINGS_SUBTITLE, onClose, children }) => {
  const Icon = WIDGET_ICONS[WIDGET_REGISTRY.find((w) => w.type === type)?.icon] ?? GearFill;
  return (
    <DialogShell icon={icon ?? <Icon size={15} />} title={title} subtitle={subtitle} onClose={onClose}>
      <Suspense fallback={<PanelLoading />}>{children}</Suspense>
    </DialogShell>
  );
};
